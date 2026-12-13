import type { D1Database } from "./db/d1";
import type { PaymentMethod, SaleChannel } from "./direct-sales";
import type { PlannedLine, StockPlan } from "./sale";

/**
 * Numero della vendita nel suo mercatino (1, 2, 3… per evento), calcolato: `number` resta il
 * contatore unico dell'app. Le vendite di un evento si eliminano solo con l'evento intero,
 * quindi il numero non cambia.
 */
const EVENT_NUMBER = `(SELECT COUNT(*) FROM sales x
  WHERE x.event_id = s.event_id AND x.number <= s.number) AS event_number`;

export interface SaleRow {
  /** Contatore unico dell'app (interno) */
  number: number;
  /** Numero mostrato: progressivo nel mercatino */
  event_number: number;
  id: string;
  event_id: string;
  event_name: string;
  created_at: string;
  payment: PaymentMethod;
  channel: SaleChannel;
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
  /** Operatori (id utente; null per le vendite precedenti allo Step 15) */
  created_by: number | null;
  cancelled_by: number | null;
  payment_changed_by: number | null;
  payment_changed_at: string | null;
  /** Vendita diretta con pagamento in futuro: in attesa finché paid_at è vuoto */
  pay_later: number;
  paid_at: string | null;
  paid_by: number | null;
}

/** Vendita con i nomi degli operatori, per la pagina Vendite. */
export interface SaleListRow extends SaleRow {
  created_by_name: string | null;
  cancelled_by_name: string | null;
  payment_changed_by_name: string | null;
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
  payment: PaymentMethod;
  /** Di base mercatino */
  channel?: SaleChannel;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  cashReceivedCents: number | null;
  customerEmail: string | null;
  customerFirstName?: string | null;
  customerLastName?: string | null;
  stockPlan: StockPlan;
  lines: PlannedLine[];
  /** Operatore che ha registrato la vendita */
  createdBy?: number | null;
  /** Vendita diretta: il cliente pagherà più avanti */
  payLater?: boolean;
}

export async function getSale(db: D1Database, id: string) {
  const sale = await db
    .prepare(`SELECT s.*, ${EVENT_NUMBER} FROM sales s WHERE s.id = ?`)
    .bind(id)
    .first<SaleRow>();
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
          customer_first_name, customer_last_name, created_by, channel, pay_later)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        s.createdBy ?? null,
        s.channel ?? "mercatino",
        s.payLater ? 1 : 0,
      ),
    ...s.lines.map((l) =>
      db
        .prepare(
          `INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents, discount_type,
            discount_value, discount_cents, total_cents, manage_stock, counted, category)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          l.category ?? null,
        ),
    ),
  ]);
}

export async function markStockApplied(db: D1Database, id: string) {
  await db.prepare("UPDATE sales SET stock_applied = 1 WHERE id = ?").bind(id).run();
}

export interface SaleWithLines {
  sale: SaleListRow;
  lines: SaleLineRow[];
}

/** Vendite di un evento, dalla più recente, con le righe. */
export async function listSales(db: D1Database, eventId: string): Promise<SaleWithLines[]> {
  const [{ results: sales }, { results: lines }] = await Promise.all([
    db
      .prepare(
        `SELECT s.*, ${EVENT_NUMBER}, c.display_name AS created_by_name, x.display_name AS cancelled_by_name,
           p.display_name AS payment_changed_by_name
         FROM sales s
         LEFT JOIN users c ON c.id = s.created_by
         LEFT JOIN users x ON x.id = s.cancelled_by
         LEFT JOIN users p ON p.id = s.payment_changed_by
         WHERE s.event_id = ? ORDER BY s.number DESC`,
      )
      .bind(eventId)
      .all<SaleListRow>(),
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

/** Anno della vendita in Italia (come nelle statistiche: +1 ora, basta per l'anno). */
const ROME_YEAR = "strftime('%Y', s.created_at, '+1 hour')";

/**
 * Vendite dirette valide (le annullate sono eliminate) raggruppate per anno, le più recenti prima
 * (anche quelle registrate con un giorno passato): la tendina "Vendite dirette" delle statistiche.
 */
export async function listDirectSalesByYear(
  db: D1Database,
): Promise<Record<number, SaleWithLines[]>> {
  const [{ results: sales }, { results: lines }] = await Promise.all([
    db
      .prepare(
        `SELECT s.*, ${EVENT_NUMBER}, CAST(${ROME_YEAR} AS INTEGER) AS year,
           c.display_name AS created_by_name, x.display_name AS cancelled_by_name,
           p.display_name AS payment_changed_by_name
         FROM sales s
         LEFT JOIN users c ON c.id = s.created_by
         LEFT JOIN users x ON x.id = s.cancelled_by
         LEFT JOIN users p ON p.id = s.payment_changed_by
         WHERE s.channel = 'diretta' AND s.status = 'completed'
         ORDER BY s.created_at DESC, s.number DESC`,
      )
      .all<SaleListRow & { year: number }>(),
    db
      .prepare(
        `SELECT l.* FROM sale_lines l JOIN sales s ON s.id = l.sale_id
         WHERE s.channel = 'diretta' AND s.status = 'completed' ORDER BY l.rowid`,
      )
      .all<SaleLineRow>(),
  ]);
  const bySale = new Map<string, SaleLineRow[]>();
  for (const l of lines) bySale.set(l.sale_id, [...(bySale.get(l.sale_id) ?? []), l]);
  const byYear: Record<number, SaleWithLines[]> = {};
  for (const { year, ...sale } of sales) {
    (byYear[year] ??= []).push({ sale, lines: bySale.get(sale.id) ?? [] });
  }
  return byYear;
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

export async function setPayment(
  db: D1Database,
  id: string,
  payment: PaymentMethod,
  userId: number | null = null,
) {
  await db
    .prepare(
      `UPDATE sales SET payment = ?,
         cash_received_cents = CASE WHEN ? = 'contanti' THEN cash_received_cents ELSE NULL END,
         payment_changed_by = ?, payment_changed_at = ?
       WHERE id = ?`,
    )
    .bind(payment, payment, userId, new Date().toISOString(), id)
    .run();
}

/**
 * "Pagamento ottenuto" di una vendita diretta in attesa: scrive quando, chi e con che metodo.
 * Vale solo una volta (true se la vendita era davvero in attesa).
 */
export async function markPaid(
  db: D1Database,
  id: string,
  payment: PaymentMethod,
  userId: number | null = null,
  at = new Date().toISOString(),
): Promise<boolean> {
  const row = await db
    .prepare(
      `UPDATE sales SET paid_at = ?, paid_by = ?, payment = ?
       WHERE id = ? AND channel = 'diretta' AND status = 'completed'
         AND pay_later = 1 AND paid_at IS NULL
       RETURNING id`,
    )
    .bind(at, userId, payment, id)
    .first<{ id: string }>();
  return row !== null;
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
      `SELECT s.*, ${EVENT_NUMBER} FROM sales s
       WHERE s.customer_email IS NOT NULL AND s.status = 'completed'
         AND (s.brevo_status IS NULL OR s.brevo_status = 'error') AND s.created_at < ?
       ORDER BY s.created_at LIMIT ?`,
    )
    .bind(olderThan, limit)
    .all<SaleRow>();
  return results;
}

/** Vendite valide (non annullate) dell'evento: dalla prima il carico si blocca. */
export async function validSalesCount(db: D1Database, eventId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM sales WHERE event_id = ? AND status = 'completed'")
    .bind(eventId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}
