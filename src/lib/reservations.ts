import { z } from "zod";
import { cartTotals, type CartLine } from "./cart";
import type { D1Database } from "./db/d1";
import type { StockPlan } from "./sale";

/**
 * Prenotazioni (Step 39): pezzi in magazzino messi da parte per un cliente, solo a mercatino
 * spento. Escono subito dalla giacenza WooCommerce (il sito non li vende più); al ritiro la
 * prenotazione diventa una vendita diretta senza scalare di nuovo; annullata, i pezzi tornano.
 */

export type ReservationStatus = "open" | "picked_up" | "cancelled";

/** Nome del cliente più lungo accettato. */
export const RESERVATION_NAME_MAX = 80;
export const RESERVATION_NOTE_MAX = 300;

const discountSchema = z.union([
  z.object({ type: z.literal("amount"), cents: z.number().int() }),
  z.object({ type: z.literal("percent"), percent: z.number() }),
]);

/** Righe della prenotazione: solo prodotti del magazzino (id positivo), come nel carrello. */
export const reservationLinesSchema = z
  .array(
    z.object({
      productId: z.number().int().positive(),
      name: z.string().max(200),
      unitPriceCents: z.number().int().nonnegative(),
      qty: z.number().int().positive().max(999),
      discount: discountSchema.nullable(),
    }),
  )
  .min(1)
  .max(100);

const detailsSchema = {
  customerName: z.string().trim().min(1, "Scrivi il nome del cliente.").max(RESERVATION_NAME_MAX),
  note: z.string().trim().max(RESERVATION_NOTE_MAX).optional().default(""),
  /** Giorno previsto del ritiro (AAAA-MM-GG), vuoto = non deciso */
  pickupOn: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/)
    .optional()
    .default(""),
};

export const newReservationSchema = z.object({
  /** Id generato nel browser: protegge da doppioni */
  id: z.uuid(),
  ...detailsSchema,
  lines: reservationLinesSchema,
});

export const editReservationSchema = z.object({
  id: z.uuid(),
  ...detailsSchema,
  lines: reservationLinesSchema,
});

export type NewReservation = z.infer<typeof newReservationSchema>;
export type EditReservation = z.infer<typeof editReservationSchema>;

export interface ReservationRow {
  id: string;
  number: number;
  created_at: string;
  created_by: number | null;
  customer_name: string;
  note: string | null;
  pickup_on: string | null;
  lines: string;
  status: ReservationStatus;
  stock_plan: string;
  stock_applied: number;
  edit_plan: string | null;
  edit_lines: string | null;
  cancel_plan: string | null;
  updated_at: string | null;
  updated_by: number | null;
  closed_at: string | null;
  closed_by: number | null;
  sale_id: string | null;
}

export const parseLines = (json: string): CartLine[] => JSON.parse(json) as CartLine[];

/** Pezzi per prodotto. */
export function qtyByProduct(lines: Pick<CartLine, "productId" | "qty">[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const l of lines) out.set(l.productId, (out.get(l.productId) ?? 0) + l.qty);
  return out;
}

/**
 * Differenza di pezzi per prodotto fra due versioni delle righe: positivo = pezzi in più da
 * togliere dalla giacenza, negativo = pezzi da rimettere. Solo i prodotti che cambiano.
 */
export function reservationDelta(
  before: Pick<CartLine, "productId" | "qty">[],
  after: Pick<CartLine, "productId" | "qty">[],
): Map<number, number> {
  const a = qtyByProduct(before);
  const b = qtyByProduct(after);
  const out = new Map<number, number>();
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const d = (b.get(id) ?? 0) - (a.get(id) ?? 0);
    if (d !== 0) out.set(id, d);
  }
  return out;
}

/** Totale della prenotazione (dopo gli sconti), come nel carrello. */
export const reservationTotal = (lines: CartLine[]) => cartTotals(lines).total;

export async function getReservation(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM reservations WHERE id = ?").bind(id).first<ReservationRow>();
}

/** Registra la prenotazione (giacenza non ancora scritta: stock_applied = 0). */
export async function insertReservation(
  db: D1Database,
  r: {
    id: string;
    customerName: string;
    note: string;
    pickupOn: string;
    lines: CartLine[];
    stockPlan: StockPlan;
    createdBy: number | null;
    createdAt?: string;
  },
) {
  await db
    .prepare(
      `INSERT INTO reservations (id, number, created_at, created_by, customer_name, note, pickup_on,
         lines, stock_plan)
       VALUES (?, (SELECT COALESCE(MAX(number), 0) + 1 FROM reservations), ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      r.id,
      r.createdAt ?? new Date().toISOString(),
      r.createdBy,
      r.customerName,
      r.note || null,
      r.pickupOn || null,
      JSON.stringify(r.lines),
      JSON.stringify(r.stockPlan),
    )
    .run();
}

/** Prenotazioni aperte, prima quelle da ritirare prima (senza data in fondo). */
export async function listOpenReservations(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.*, u.display_name AS created_by_name FROM reservations r
       LEFT JOIN users u ON u.id = r.created_by
       WHERE r.status = 'open'
       ORDER BY r.pickup_on IS NULL, r.pickup_on, r.number`,
    )
    .all<ReservationRow & { created_by_name: string | null }>();
  return results;
}

/** Pezzi prenotati per prodotto (prenotazioni aperte): "N prenotati" in cassa. */
export async function reservedByProduct(db: D1Database): Promise<Record<number, number>> {
  const { results } = await db
    .prepare("SELECT lines FROM reservations WHERE status = 'open'")
    .all<{ lines: string }>();
  const out: Record<number, number> = {};
  for (const r of results) {
    for (const l of parseLines(r.lines)) out[l.productId] = (out[l.productId] ?? 0) + l.qty;
  }
  return out;
}

/** C'è una prenotazione aperta con il giorno di ritiro già passato? (pallino sul menu) */
export async function hasOverdueReservations(db: D1Database, today: string): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT 1 AS x FROM reservations WHERE status = 'open' AND pickup_on IS NOT NULL AND pickup_on < ? LIMIT 1",
    )
    .bind(today)
    .first();
  return row !== null;
}
