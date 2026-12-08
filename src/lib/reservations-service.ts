import "server-only";
import type { CartLine } from "./cart";
import { buildCatalog, directCatalog, type PosProduct } from "./catalog";
import type { D1Database } from "./db/d1";
import { DIRECT_EVENT_ID } from "./direct-sales";
import { getWooEnv, type WooEnv } from "./env";
import { getActiveEvent } from "./event-stock-repo";
import {
  getReservation,
  insertReservation,
  parseLines,
  qtyByProduct,
  reservationDelta,
  type EditReservation,
  type NewReservation,
  type ReservationRow,
} from "./reservations";
import type { StockPlan } from "./sale";
import { applyStockPlan, fetchLineProducts } from "./sales-service";
import { assertWriteAllowed, isTestMode } from "./woo/guard";

export class ReservationError extends Error {
  override name = "ReservationError";
}

/** Prodotti del magazzino appena letti da WooCommerce, come nella vendita diretta. */
async function directProducts(ids: number[], env: WooEnv): Promise<Map<number, PosProduct>> {
  const raw = await fetchLineProducts(ids, env);
  const opts = {
    testProductId: env.WOO_TEST_PRODUCT_ID,
    testMode: isTestMode(env.WOO_WRITE_ALLOWLIST),
  };
  return new Map(directCatalog(buildCatalog(raw, opts, new Map(), [])).map((p) => [p.id, p]));
}

async function assertNoActiveEvent(db: D1Database, what: string) {
  const event = await getActiveEvent(db);
  if (event) {
    throw new ReservationError(
      `È attivo il mercatino ${event.name}: ${what} si fanno a mercatino spento.`,
    );
  }
}

/**
 * Piano delle giacenze per una differenza di pezzi (positivo = da togliere, negativo = da
 * rimettere): valori finali assoluti, solo per i prodotti con giacenza gestita. Controlla che i
 * pezzi da togliere ci siano e che i prezzi del carrello siano quelli attuali.
 */
function planDelta(
  delta: Map<number, number>,
  products: Map<number, PosProduct>,
  lines: CartLine[],
): StockPlan {
  const errors: string[] = [];
  const plan: StockPlan = {};
  for (const l of lines) {
    const p = products.get(l.productId);
    if (!p) errors.push(`${l.name} non è più in vendita.`);
    else if (p.priceCents !== l.unitPriceCents) {
      errors.push(`Il prezzo di ${p.name} è cambiato: ricontrolla il carrello.`);
    }
  }
  for (const [id, d] of delta) {
    const p = products.get(id);
    if (!p || !p.manageStock) continue;
    const stock = p.stockTotal ?? 0;
    if (d > 0 && d > Math.max(0, stock)) {
      errors.push(
        stock <= 0
          ? `${p.name} è finito in magazzino.`
          : `${p.name}: in magazzino ne restano ${stock}, ne servono ${d}.`,
      );
    }
    plan[String(id)] = { stock: stock - d };
  }
  if (errors.length > 0) throw new ReservationError(errors.join(" "));
  return plan;
}

/** Valori della copia del catalogo da aggiornare dopo una scrittura. */
export const planToCatalog = (plan: StockPlan) =>
  Object.entries(plan)
    .filter(([, t]) => t.stock !== undefined)
    .map(([id, t]) => ({ id: Number(id), stockTotal: t.stock! }));

/** Completa una creazione o una modifica rimasta a metà (WooCommerce non raggiunto). */
async function finishPending(r: ReservationRow, db: D1Database, env: WooEnv) {
  if (r.status === "open" && r.stock_applied !== 1) {
    await applyStockPlan(
      JSON.parse(r.stock_plan) as StockPlan,
      DIRECT_EVENT_ID,
      db,
      env,
      db.prepare("UPDATE reservations SET stock_applied = 1 WHERE id = ?").bind(r.id),
    );
  }
  if (r.status === "open" && r.edit_plan && r.edit_lines) {
    await applyStockPlan(
      JSON.parse(r.edit_plan) as StockPlan,
      DIRECT_EVENT_ID,
      db,
      env,
      db
        .prepare(
          "UPDATE reservations SET lines = edit_lines, edit_plan = NULL, edit_lines = NULL WHERE id = ?",
        )
        .bind(r.id),
    );
  }
}

/**
 * Nuova prenotazione: i pezzi escono dalla giacenza WooCommerce. Con lo stesso id un nuovo
 * tentativo riprende dal punto in cui si era fermato.
 */
export async function createReservation(
  input: NewReservation,
  db: D1Database,
  env: WooEnv = getWooEnv(),
  userId: number | null = null,
): Promise<{ number: number; plan: StockPlan }> {
  const ids = [...new Set(input.lines.map((l) => l.productId))];
  assertWriteAllowed(ids, env.WOO_WRITE_ALLOWLIST);
  const existing = await getReservation(db, input.id);
  if (existing) {
    await finishPending(existing, db, env);
    return { number: existing.number, plan: JSON.parse(existing.stock_plan) as StockPlan };
  }
  await assertNoActiveEvent(db, "le prenotazioni");
  if (ids.length !== input.lines.length) {
    throw new ReservationError("Un prodotto compare due volte nel carrello.");
  }
  const products = await directProducts(ids, env);
  const plan = planDelta(qtyByProduct(input.lines), products, input.lines);
  await insertReservation(db, {
    id: input.id,
    customerName: input.customerName,
    note: input.note,
    pickupOn: input.pickupOn,
    lines: input.lines,
    stockPlan: plan,
    createdBy: userId,
  });
  const saved = (await getReservation(db, input.id))!;
  await finishPending(saved, db, env);
  return { number: saved.number, plan };
}

/**
 * Modifica: prodotti e pezzi (scala o rimette solo la differenza), cliente, nota e data di
 * ritiro. Il piano della modifica si salva prima di scrivere: un nuovo tentativo lo completa.
 */
export async function updateReservation(
  input: EditReservation,
  db: D1Database,
  env: WooEnv = getWooEnv(),
  userId: number | null = null,
): Promise<{ number: number; plan: StockPlan }> {
  let r = await getReservation(db, input.id);
  if (!r || r.status !== "open") {
    throw new ReservationError("Prenotazione non trovata: forse è già stata ritirata o annullata.");
  }
  if (r.cancel_plan) {
    throw new ReservationError(
      "L'annullamento di questa prenotazione non è finito: riprova con Annulla prenotazione.",
    );
  }
  await assertNoActiveEvent(db, "le modifiche alle prenotazioni");
  const ids = [...new Set(input.lines.map((l) => l.productId))];
  if (ids.length !== input.lines.length) {
    throw new ReservationError("Un prodotto compare due volte nel carrello.");
  }
  // Una modifica precedente rimasta a metà si completa prima
  await finishPending(r, db, env);
  r = (await getReservation(db, input.id))!;

  const before = parseLines(r.lines);
  const delta = reservationDelta(before, input.lines);
  assertWriteAllowed([...delta.keys()], env.WOO_WRITE_ALLOWLIST);
  const products = await directProducts([...new Set([...ids, ...delta.keys()])], env);
  const plan = planDelta(delta, products, input.lines);

  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE reservations SET edit_plan = ?, edit_lines = ?, customer_name = ?, note = ?,
         pickup_on = ?, updated_at = ?, updated_by = ?
       WHERE id = ? AND status = 'open' AND edit_plan IS NULL`,
    )
    .bind(
      JSON.stringify(plan),
      JSON.stringify(input.lines),
      input.customerName,
      input.note || null,
      input.pickupOn || null,
      now,
      userId,
      input.id,
    )
    .run();
  await finishPending((await getReservation(db, input.id))!, db, env);
  return { number: r.number, plan };
}

/** Annullamento: i pezzi tornano nella giacenza WooCommerce (anche con un evento attivo). */
export async function cancelReservation(
  id: string,
  db: D1Database,
  env: WooEnv = getWooEnv(),
  userId: number | null = null,
): Promise<StockPlan> {
  let r = await getReservation(db, id);
  if (!r || r.status !== "open") {
    throw new ReservationError("Prenotazione non trovata: forse è già stata ritirata o annullata.");
  }
  if (!r.cancel_plan) {
    // Creazione o modifica rimasta a metà: prima si completa, poi si rimette tutto
    await finishPending(r, db, env);
    r = (await getReservation(db, id))!;
    const lines = parseLines(r.lines);
    const back = new Map([...qtyByProduct(lines)].map(([pid, q]) => [pid, -q]));
    assertWriteAllowed([...back.keys()], env.WOO_WRITE_ALLOWLIST);
    const products = await directProducts([...back.keys()], env);
    const plan: StockPlan = {};
    for (const [pid, d] of back) {
      const p = products.get(pid);
      if (p?.manageStock) plan[String(pid)] = { stock: (p.stockTotal ?? 0) - d };
    }
    await db
      .prepare("UPDATE reservations SET cancel_plan = ? WHERE id = ? AND cancel_plan IS NULL")
      .bind(JSON.stringify(plan), id)
      .run();
    r = (await getReservation(db, id))!;
  }
  const plan = JSON.parse(r.cancel_plan!) as StockPlan;
  await applyStockPlan(
    plan,
    DIRECT_EVENT_ID,
    db,
    env,
    db
      .prepare(
        `UPDATE reservations SET status = 'cancelled', closed_at = ?, closed_by = ?
         WHERE id = ? AND status = 'open'`,
      )
      .bind(new Date().toISOString(), userId, id),
  );
  return plan;
}
