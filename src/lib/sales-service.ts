import "server-only";
import { buildCatalog, directCatalog } from "./catalog";
import type { D1Database } from "./db/d1";
import {
  DIRECT_EVENT_ID,
  DIRECT_EVENT_NAME,
  customSaleProducts,
  directSaleTime,
} from "./direct-sales";
import { getWooEnv, type WooEnv } from "./env";
import { eventOnlyProducts, isEventOnlyId } from "./event-products";
import { eventStockStatements, getActiveEvent, getEventStock } from "./event-stock-repo";
import {
  planSale,
  stockPlanToEventUpdates,
  stockPlanToWooUpdates,
  type SaleInput,
  type StockPlan,
} from "./sale";
import { claimCancelPlan, getSale, insertSale } from "./sales-repo";
import { batchUpdateProducts, PRODUCT_FIELDS, wooGetAll } from "./woo/client";
import { assertWriteAllowed, isTestMode } from "./woo/guard";
import type { WooProduct } from "./woo/types";

const wooIds = (ids: number[]) => ids.filter((id) => !isEventOnlyId(id));

export class SaleError extends Error {
  override name = "SaleError";
}

export interface SaleResult {
  saleNumber: number;
  totalCents: number;
  /** true se la vendita era già registrata (nuovo tentativo dopo un errore) */
  resumed: boolean;
  /** Valori finali scritti (per aggiornare la copia del catalogo) */
  stockPlan: StockPlan;
}

/**
 * Solo i prodotti WooCommerce del carrello, appena letti: più veloce che rileggere tutto il
 * catalogo. I prodotti creati solo per l'evento (id negativi) non si chiedono a WooCommerce.
 */
async function fetchLineProducts(allIds: number[], env: WooEnv): Promise<WooProduct[]> {
  const ids = wooIds(allIds);
  if (ids.length === 0) return [];
  return wooGetAll<WooProduct>(
    "products",
    { include: ids.join(","), status: "any", _fields: PRODUCT_FIELDS },
    env,
  );
}

/**
 * Scrive i valori finali: giacenza totale su WooCommerce (solo prodotti gestiti), poi pezzi al
 * banco e segno di completamento su D1 in un'unica transazione. Valori assoluti: ritentare non
 * cambia il risultato.
 */
async function applyStockPlan(
  plan: StockPlan,
  eventId: string,
  db: D1Database,
  env: WooEnv,
  finalStatement: ReturnType<D1Database["prepare"]>,
) {
  const woo = stockPlanToWooUpdates(plan);
  if (woo.length > 0) await batchUpdateProducts(woo, env);
  await db.batch([
    ...eventStockStatements(db, eventId, stockPlanToEventUpdates(plan)),
    finalStatement,
  ]);
}

/**
 * Registra una vendita: niente ordine WooCommerce.
 * 1. rilettura dei prodotti del carrello (WooCommerce) e dei pezzi al banco (D1), controlli
 * 2. vendita su D1 (id della vendita come chiave: niente doppioni)
 * 3. giacenza totale su WooCommerce, pezzi al banco su D1, vendita segnata come applicata
 * Un nuovo tentativo con lo stesso id riprende dal punto in cui si era fermato.
 */
export async function registerSale(
  input: SaleInput,
  db: D1Database,
  env: WooEnv = getWooEnv(),
  /** Operatore che registra la vendita */
  userId: number | null = null,
): Promise<SaleResult> {
  const ids = [...new Set(input.lines.map((l) => l.productId))];
  // Modalità test: solo prodotti dell'allowlist (quelli creati per l'evento non sono su WooCommerce)
  assertWriteAllowed(wooIds(ids), env.WOO_WRITE_ALLOWLIST);

  const existing = await getSale(db, input.saleId);
  if (existing) return resume(existing, input, db, env);

  const direct = input.channel === "diretta";
  const when = direct ? directSaleTime(input.soldOn) : null;
  if (when && !when.ok) throw new SaleError(when.error);

  const [raw, event] = await Promise.all([fetchLineProducts(ids, env), getActiveEvent(db)]);
  if (direct) {
    if (event) {
      throw new SaleError(
        `È attivo il mercatino ${event.name}: le vendite dirette si fanno a mercatino spento. Ricarica la cassa.`,
      );
    }
  } else if (!event || event.id !== input.eventId) {
    throw new SaleError("L'evento attivo è cambiato: ricarica la cassa.");
  }
  const saleEvent = direct
    ? { id: DIRECT_EVENT_ID, name: DIRECT_EVENT_NAME }
    : { id: event!.id, name: event!.name };
  const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
  const catalogOpts = { testProductId: env.WOO_TEST_PRODUCT_ID, testMode };
  let products;
  if (direct) {
    // Niente pezzi al banco: conta solo la giacenza totale di WooCommerce
    // Prodotti personalizzati (id negativo): titolo e prezzo dalla cassa, senza giacenza
    const custom = customSaleProducts(input.lines);
    if (custom.errors.length > 0) throw new SaleError(custom.errors.join(" "));
    products = [
      ...directCatalog(buildCatalog(raw, catalogOpts, new Map(), [])),
      ...custom.products,
    ];
  } else {
    const stock = await getEventStock(db, saleEvent.id);
    const extra = ids.some(isEventOnlyId) ? await eventOnlyProducts(db, saleEvent.id, stock) : [];
    products = buildCatalog(raw, catalogOpts, stock, extra);
  }

  const plan = planSale(input, products);
  if (plan.errors.length > 0) throw new SaleError(plan.errors.join(" "));

  try {
    await insertSale(db, {
      id: input.saleId,
      eventId: saleEvent.id,
      eventName: saleEvent.name,
      createdAt: when?.ok ? when.createdAt : new Date().toISOString(),
      channel: input.channel,
      payment: input.payment,
      subtotalCents: plan.subtotalCents,
      discountCents: plan.discountCents,
      totalCents: plan.totalCents,
      cashReceivedCents:
        input.payment === "contanti" && !input.payLater ? input.cashReceivedCents : null,
      customerEmail: plan.email,
      customerFirstName: plan.firstName,
      customerLastName: plan.lastName,
      stockPlan: plan.stockPlan,
      lines: plan.lines,
      createdBy: userId,
      payLater: direct && input.payLater && plan.totalCents > 0,
    });
  } catch (e) {
    // Due richieste quasi simultanee con lo stesso id: la seconda riprende la prima
    const again = await getSale(db, input.saleId);
    if (again) return resume(again, input, db, env);
    throw e;
  }

  await applyStockPlan(
    plan.stockPlan,
    saleEvent.id,
    db,
    env,
    db.prepare("UPDATE sales SET stock_applied = 1 WHERE id = ?").bind(input.saleId),
  );
  const saved = await getSale(db, input.saleId);
  return {
    saleNumber: saved!.sale.event_number,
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
      `Per questa vendita esiste già la vendita n. ${sale.event_number} con prodotti diversi dal carrello. Svuota il carrello e ricomincia.`,
    );
  }
  const plan = JSON.parse(sale.stock_plan) as StockPlan;
  if (sale.status === "completed" && sale.stock_applied !== 1) {
    await applyStockPlan(
      plan,
      sale.event_id,
      db,
      env,
      db.prepare("UPDATE sales SET stock_applied = 1 WHERE id = ?").bind(sale.id),
    );
  }
  return {
    saleNumber: sale.event_number,
    totalCents: sale.total_cents,
    resumed: true,
    stockPlan: plan,
  };
}

/**
 * Annulla una vendita: rimette giacenza totale (WooCommerce) e pezzi al banco (D1).
 * 1. valori finali calcolati dai dati attuali (attuale + pezzi venduti) e salvati nella vendita
 * 2. scrittura (valori assoluti: ritentare non raddoppia)
 * 3. vendita segnata come annullata
 * Solo per le vendite dell'evento attivo.
 */
export async function cancelSale(
  saleId: string,
  /** Evento attivo (null se nessuno): le vendite dirette si annullano comunque */
  activeEventId: string | null,
  db: D1Database,
  env: WooEnv = getWooEnv(),
  /** Operatore che annulla */
  userId: number | null = null,
): Promise<StockPlan> {
  const found = await getSale(db, saleId);
  if (!found) throw new SaleError("Vendita non trovata.");
  const { sale, lines } = found;
  if (sale.status === "cancelled")
    throw new SaleError(`La vendita n. ${sale.event_number} è già annullata.`);
  if (sale.channel !== "diretta" && sale.event_id !== activeEventId) {
    throw new SaleError("Si possono annullare solo le vendite dell'evento attivo.");
  }
  assertWriteAllowed(wooIds(lines.map((l) => l.product_id)), env.WOO_WRITE_ALLOWLIST);

  let plan: StockPlan = sale.cancel_plan ? (JSON.parse(sale.cancel_plan) as StockPlan) : {};
  if (!sale.cancel_plan) {
    if (sale.stock_applied === 1) {
      const [raw, stock] = await Promise.all([
        fetchLineProducts(
          lines.map((l) => l.product_id),
          env,
        ),
        getEventStock(db, sale.event_id),
      ]);
      const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
      const extra = lines.some((l) => isEventOnlyId(l.product_id))
        ? await eventOnlyProducts(db, sale.event_id, stock)
        : [];
      const products = buildCatalog(
        raw,
        { testProductId: env.WOO_TEST_PRODUCT_ID, testMode },
        stock,
        extra,
      );
      const byId = new Map(products.map((p) => [p.id, p]));
      for (const l of lines) {
        const p = byId.get(l.product_id);
        if (!p) continue;
        const target: { stock?: number; event?: number } = {};
        if (l.manage_stock === 1 && p.manageStock) target.stock = (p.stockTotal ?? 0) + l.qty;
        if (l.counted === 1) target.event = (p.eventStock ?? 0) + l.qty;
        if (target.stock !== undefined || target.event !== undefined) plan[String(p.id)] = target;
      }
    }
    await claimCancelPlan(db, saleId, plan);
    // Se un'altra richiesta ha salvato il piano per prima, si usa il suo
    const again = await getSale(db, saleId);
    plan = JSON.parse(again!.sale.cancel_plan ?? "{}") as StockPlan;
  }

  await applyStockPlan(
    plan,
    sale.event_id,
    db,
    env,
    db
      .prepare(
        "UPDATE sales SET status = 'cancelled', cancelled_at = ?, cancelled_by = ? WHERE id = ? AND status = 'completed'",
      )
      .bind(new Date().toISOString(), userId, saleId),
  );
  return plan;
}
