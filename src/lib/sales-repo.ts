import type { D1Database } from "./db/d1";
import type { PlannedLine, StockPlan } from "./sale";

export interface SaleRow {
  number: number;
  id: string;
  event_id: string;
  event_name: string;
  created_at: string;
  payment: "contanti" | "sumup";
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  cash_received_cents: number | null;
  customer_email: string | null;
  status: "completed" | "cancelled";
  cancelled_at: string | null;
  stock_plan: string;
  stock_applied: number;
  cancel_plan: string | null;
  customer_first_name: string | null;
  customer_last_name: string | null;
  brevo_status: "synced" | "error" | null;
  brevo_error: string | null;
  brevo_synced_at: string | null;
}

export interface SaleLineRow {
  sale_id: string;
  product_id: number;
  name: string;
  qty: number;
  unit_price_cents: number;
  discount_type: "amount" | "percent" | null;
  discount_value: number | null;
  discount_cents: number;
  total_cents: number;
  manage_stock: number;
  counted: number;
}

export interface NewSale {
  id: string;
  eventId: string;
  eventName: string;
  createdAt: string;
  payment: "contanti" | "sumup";
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  cashReceivedCents: number | null;
  customerEmail: string | null;
  customerFirstName?: string | null;
  customerLastName?: string | null;
  stockPlan: StockPlan;
  lines: PlannedLine[];
}

export async function getSale(db: D1Database, id: string) {
  const sale = await db.prepare("SELECT * FROM sales WHERE id = ?").bind(id).first<SaleRow>();
  if (!sale) return null;
  const { results: lines } = await db
    .prepare("SELECT * FROM sale_lines WHERE sale_id = ? ORDER BY rowid")
    .bind(id)
    .all<SaleLineRow>();
  return { sale, lines };
}

/** Registra vendita e righe in un'unica transazione. */
export async function insertSale(db: D1Database, s: NewSale) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
          discount_cents, total_cents, cash_received_cents, customer_email, stock_plan,
          customer_first_name, customer_last_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        s.id,
        s.eventId,
        s.eventName,
        s.createdAt,
        s.payment,
        s.subtotalCents,
        s.discountCents,
        s.totalCents,
        s.cashReceivedCents,
        s.customerEmail,
        JSON.stringify(s.stockPlan),
        s.customerFirstName ?? null,
        s.customerLastName ?? null,
      ),
    ...s.lines.map((l) =>
      db
        .prepare(
          `INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents, discount_type,
            discount_value, discount_cents, total_cents, manage_stock, counted)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          s.id,
          l.productId,
          l.name,
          l.qty,
          l.unitPriceCents,
          l.discountType,
          l.discountValue,
          l.discountCents,
          l.totalCents,
          l.manageStock ? 1 : 0,
          l.counted ? 1 : 0,
        ),
    ),
  ]);
}

export async function markStockApplied(db: D1Database, id: string) {
  await db.prepare("UPDATE sales SET stock_applied = 1 WHERE id = ?").bind(id).run();
}

export interface SaleWithLines {
  sale: SaleRow;
  lines: SaleLineRow[];
}

/** Vendite di un evento, dalla più recente, con le righe. */
export async function listSales(db: D1Database, eventId: string): Promise<SaleWithLines[]> {
  const [{ results: sales }, { results: lines }] = await Promise.all([
    db
      .prepare("SELECT * FROM sales WHERE event_id = ? ORDER BY number DESC")
      .bind(eventId)
      .all<SaleRow>(),
    db
      .prepare(
        `SELECT l.* FROM sale_lines l JOIN sales s ON s.id = l.sale_id
         WHERE s.event_id = ? ORDER BY l.rowid`,
      )
      .bind(eventId)
      .all<SaleLineRow>(),
  ]);
  const bySale = new Map<string, SaleLineRow[]>();
  for (const l of lines) bySale.set(l.sale_id, [...(bySale.get(l.sale_id) ?? []), l]);
  return sales.map((sale) => ({ sale, lines: bySale.get(sale.id) ?? [] }));
}

/** Salva il piano di annullamento solo se non ce n'è già uno (prima richiesta vince). */
export async function claimCancelPlan(db: D1Database, id: string, plan: unknown) {
  await db
    .prepare("UPDATE sales SET cancel_plan = ? WHERE id = ? AND cancel_plan IS NULL")
    .bind(JSON.stringify(plan), id)
    .run();
}

export async function markCancelled(db: D1Database, id: string, at = new Date().toISOString()) {
  await db
    .prepare(
      "UPDATE sales SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'completed'",
    )
    .bind(at, id)
    .run();
}

export async function setPayment(db: D1Database, id: string, payment: "contanti" | "sumup") {
  await db
    .prepare(
      "UPDATE sales SET payment = ?, cash_received_cents = CASE WHEN ? = 'sumup' THEN NULL ELSE cash_received_cents END WHERE id = ?",
    )
    .bind(payment, payment, id)
    .run();
}

export async function markBrevo(
  db: D1Database,
  id: string,
  result: { ok: true } | { ok: false; error: string },
) {
  await db
    .prepare("UPDATE sales SET brevo_status = ?, brevo_error = ?, brevo_synced_at = ? WHERE id = ?")
    .bind(
      result.ok ? "synced" : "error",
      result.ok ? null : result.error.slice(0, 300),
      result.ok ? new Date().toISOString() : null,
      id,
    )
    .run();
}

/** Vendite con email non ancora inviate a Brevo (o in errore), le più vecchie per prime. */
export async function salesToSyncWithBrevo(db: D1Database, olderThan: string, limit = 5) {
  const { results } = await db
    .prepare(
      `SELECT * FROM sales WHERE customer_email IS NOT NULL AND status = 'completed'
       AND (brevo_status IS NULL OR brevo_status = 'error') AND created_at < ?
       ORDER BY created_at LIMIT ?`,
    )
    .bind(olderThan, limit)
    .all<SaleRow>();
  return results;
}
