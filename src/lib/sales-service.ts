import "server-only";
import { buildCatalog, isPosProduct, META_EVENT_STOCK, readActiveEvent } from "./catalog";
import type { D1Database } from "./db/d1";
import { getWooEnv, type WooEnv } from "./env";
import { planSale, stockPlanToUpdates, type SaleInput, type StockPlan } from "./sale";
import {
  claimCancelPlan,
  getSale,
  insertSale,
  markCancelled,
  markStockApplied,
} from "./sales-repo";
import { batchUpdateProducts, PRODUCT_FIELDS, wooGetAll } from "./woo/client";
import { assertWriteAllowed, isTestMode } from "./woo/guard";
import type { WooProduct } from "./woo/types";

export class SaleError extends Error {
  override name = "SaleError";
}

export interface SaleResult {
  saleNumber: number;
  totalCents: number;
  /** true se la vendita era già registrata (nuovo tentativo dopo un errore) */
  resumed: boolean;
  /** Valori finali scritti su WooCommerce (per aggiornare la copia del catalogo) */
  stockPlan: StockPlan;
}

/** Solo i prodotti del carrello, appena letti: più veloce che rileggere tutto il catalogo. */
function fetchLineProducts(ids: number[], env: WooEnv) {
  return wooGetAll<WooProduct>(
    "products",
    { include: ids.join(","), status: "any", _fields: PRODUCT_FIELDS },
    env,
  );
}

/** Scrive su WooCommerce i valori finali (assoluti: ripetere la scrittura non cambia nulla). */
async function applyStockPlan(plan: StockPlan, env: WooEnv) {
  const updates = stockPlanToUpdates(plan, META_EVENT_STOCK);
  if (updates.length > 0) await batchUpdateProducts(updates, env);
}

/**
 * Registra una vendita: niente ordine WooCommerce. La vendita va su D1 e WooCommerce riceve un
 * solo aggiornamento con giacenza totale e pezzi al banco.
 * 1. rilettura dei prodotti del carrello e controlli (evento, prezzi, pezzi, totale)
 * 2. vendita su D1 (id della vendita come chiave: niente doppioni)
 * 3. batch su WooCommerce con i valori finali
 * 4. vendita segnata come applicata
 * Un nuovo tentativo con lo stesso id riprende dal punto in cui si era fermato.
 */
export async function registerSale(
  input: SaleInput,
  db: D1Database,
  env: WooEnv = getWooEnv(),
): Promise<SaleResult> {
  const ids = [...new Set(input.lines.map((l) => l.productId))];
  // Modalità test: solo prodotti dell'allowlist
  assertWriteAllowed(ids, env.WOO_WRITE_ALLOWLIST);

  const existing = await getSale(db, input.saleId);
  if (existing) return resume(existing, input, db, env);

  const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
  const opts = { testProductId: env.WOO_TEST_PRODUCT_ID, testMode };
  const raw = await fetchLineProducts(ids, env);
  const event = readActiveEvent(raw.filter((p) => isPosProduct(p, opts.testProductId, testMode)));
  if (event.status !== "active" || event.event.id !== input.eventId) {
    throw new SaleError("L'evento attivo è cambiato: ricarica la cassa.");
  }

  const plan = planSale(input, buildCatalog(raw, opts));
  if (plan.errors.length > 0) throw new SaleError(plan.errors.join(" "));

  try {
    await insertSale(db, {
      id: input.saleId,
      eventId: event.event.id,
      eventName: event.event.name,
      createdAt: new Date().toISOString(),
      payment: input.payment,
      subtotalCents: plan.subtotalCents,
      discountCents: plan.discountCents,
      totalCents: plan.totalCents,
      cashReceivedCents: input.payment === "contanti" ? input.cashReceivedCents : null,
      customerEmail: plan.email,
      stockPlan: plan.stockPlan,
      lines: plan.lines,
    });
  } catch (e) {
    // Due richieste quasi simultanee con lo stesso id: la seconda riprende la prima
    const again = await getSale(db, input.saleId);
    if (again) return resume(again, input, db, env);
    throw e;
  }

  await applyStockPlan(plan.stockPlan, env);
  await markStockApplied(db, input.saleId);
  const saved = await getSale(db, input.saleId);
  return {
    saleNumber: saved!.sale.number,
    totalCents: plan.totalCents,
    resumed: false,
    stockPlan: plan.stockPlan,
  };
}

async function resume(
  existing: NonNullable<Awaited<ReturnType<typeof getSale>>>,
  input: SaleInput,
  db: D1Database,
  env: WooEnv,
): Promise<SaleResult> {
  const { sale, lines } = existing;
  const want = new Map(input.lines.map((l) => [l.productId, l.qty]));
  const same = lines.length === want.size && lines.every((l) => want.get(l.product_id) === l.qty);
  if (!same) {
    throw new SaleError(
      `Per questa vendita esiste già la vendita n. ${sale.number} con prodotti diversi dal carrello. Svuota il carrello e ricomincia.`,
    );
  }
  if (sale.status === "completed" && sale.stock_applied !== 1) {
    await applyStockPlan(JSON.parse(sale.stock_plan) as StockPlan, env);
    await markStockApplied(db, sale.id);
  }
  return {
    saleNumber: sale.number,
    totalCents: sale.total_cents,
    resumed: true,
    stockPlan: JSON.parse(sale.stock_plan) as StockPlan,
  };
}

/**
 * Annulla una vendita: rimette giacenza totale e pezzi al banco.
 * 1. valori finali calcolati dai dati attuali (attuale + pezzi venduti) e salvati nella vendita
 * 2. scrittura su WooCommerce (valori assoluti: ritentare non raddoppia)
 * 3. vendita segnata come annullata
 * Solo per le vendite dell'evento attivo.
 */
export async function cancelSale(
  saleId: string,
  activeEventId: string,
  db: D1Database,
  env: WooEnv = getWooEnv(),
): Promise<StockPlan> {
  const found = await getSale(db, saleId);
  if (!found) throw new SaleError("Vendita non trovata.");
  const { sale, lines } = found;
  if (sale.status === "cancelled")
    throw new SaleError(`La vendita n. ${sale.number} è già annullata.`);
  if (sale.event_id !== activeEventId) {
    throw new SaleError("Si possono annullare solo le vendite dell'evento attivo.");
  }
  assertWriteAllowed(
    lines.map((l) => l.product_id),
    env.WOO_WRITE_ALLOWLIST,
  );

  let plan: StockPlan = sale.cancel_plan ? (JSON.parse(sale.cancel_plan) as StockPlan) : {};
  if (!sale.cancel_plan) {
    if (sale.stock_applied === 1) {
      const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
      const products = buildCatalog(
        await fetchLineProducts(
          lines.map((l) => l.product_id),
          env,
        ),
        { testProductId: env.WOO_TEST_PRODUCT_ID, testMode },
      );
      const byId = new Map(products.map((p) => [p.id, p]));
      for (const l of lines) {
        const p = byId.get(l.product_id);
        if (!p) continue;
        const target: { stock?: number; event?: number } = {};
        if (l.manage_stock === 1 && p.manageStock) target.stock = (p.stockTotal ?? 0) + l.qty;
        if (l.counted === 1 && p.eventStock !== null) target.event = p.eventStock + l.qty;
        if (target.stock !== undefined || target.event !== undefined) plan[String(p.id)] = target;
      }
    }
    await claimCancelPlan(db, saleId, plan);
    // Se un'altra richiesta ha salvato il piano per prima, si usa il suo
    const again = await getSale(db, saleId);
    plan = JSON.parse(again!.sale.cancel_plan ?? "{}") as StockPlan;
  }

  await applyStockPlan(plan, env);
  await markCancelled(db, saleId);
  return plan;
}
