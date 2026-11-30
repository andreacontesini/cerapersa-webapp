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
          discount_cents, total_cents, cash_received_cents, customer_email, stock_plan)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
