import { z } from "zod";
import type { D1Database } from "./db/d1";
import type { PaymentMethod } from "./direct-sales";
import { parseEuroInput } from "./money";

export interface ExpenseRow {
  id: number;
  event_id: string;
  label: string;
  amount_cents: number;
  created_at: string;
  created_by: number | null;
  /** Nome di chi l'ha aggiunta (da listExpenses) */
  created_by_name?: string | null;
}

/** Voci proposte nel modulo delle spese. */
export const EXPENSE_SUGGESTIONS = ["Costo evento", "Benzina", "Parcheggio", "Pranzo"];

/** Voce che si calcola dai km percorsi. */
export const FUEL_LABEL = "Benzina";

/**
 * Costo indicativo della benzina per km, in centesimi: media tra VW Taigo 1.0 TSI e
 * Peugeot 2008 1.2 PureTech (circa 6 l/100 km reali) con benzina a circa 1,80 €/l,
 * la sola quota carburante delle tabelle ACI. Basta una stima, non il dato esatto.
 */
export const FUEL_CENTS_PER_KM = 11;

/** Km scritti a mano ("120", "85,5") → numero intero positivo, o null. */
export function parseKm(input: string): number | null {
  const t = input.trim().replace(",", ".");
  if (!/^\d{1,5}(\.\d+)?$/.test(t)) return null;
  const km = Math.round(Number(t));
  return km > 0 ? km : null;
}

/** Benzina per i km di andata e ritorno, in centesimi arrotondati all'euro (è una stima). */
export function fuelCostCents(km: number): number {
  return Math.max(100, Math.round((km * FUEL_CENTS_PER_KM) / 100) * 100);
}

/** "Benzina (120 km)" */
export const fuelExpenseLabel = (km: number) => `${FUEL_LABEL} (${km} km)`;

const expenseSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Scrivi la descrizione della spesa")
    .max(60, "Descrizione troppo lunga"),
  amount: z.string(),
});

export function parseExpenseInput(data: { label: unknown; amount: unknown }) {
  const r = expenseSchema.safeParse({ label: data.label ?? "", amount: String(data.amount ?? "") });
  if (!r.success) return { ok: false as const, error: r.error.issues[0].message };
  const cents = parseEuroInput(r.data.amount);
  if (cents === null || cents <= 0) {
    return { ok: false as const, error: "Importo non valido: usa per esempio 35,50." };
  }
  return { ok: true as const, value: { label: r.data.label, amountCents: cents } };
}

export async function listExpenses(db: D1Database, eventId: string): Promise<ExpenseRow[]> {
  const { results } = await db
    .prepare(
      `SELECT e.*, u.display_name AS created_by_name FROM event_expenses e
       LEFT JOIN users u ON u.id = e.created_by
       WHERE e.event_id = ? ORDER BY e.id`,
    )
    .bind(eventId)
    .all<ExpenseRow>();
  return results;
}

export async function addExpense(
  db: D1Database,
  e: { eventId: string; label: string; amountCents: number; createdBy?: number | null },
) {
  await db
    .prepare(
      "INSERT INTO event_expenses (event_id, label, amount_cents, created_at, created_by) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(e.eventId, e.label, e.amountCents, new Date().toISOString(), e.createdBy ?? null)
    .run();
}

export async function removeExpense(db: D1Database, id: number, eventId: string) {
  await db
    .prepare("DELETE FROM event_expenses WHERE id = ? AND event_id = ?")
    .bind(id, eventId)
    .run();
}

/** Riepilogo dell'evento: incassi per metodo, spese e netto. */
export function eventBalance(
  sales: {
    status: string;
    payment: PaymentMethod;
    total_cents: number;
    discount_cents?: number;
  }[],
  expenses: { amount_cents: number }[],
) {
  const valid = sales.filter((s) => s.status === "completed");
  const cash = valid.filter((s) => s.payment === "contanti").reduce((a, s) => a + s.total_cents, 0);
  const sumup = valid.filter((s) => s.payment === "sumup").reduce((a, s) => a + s.total_cents, 0);
  const paypal = valid.filter((s) => s.payment === "paypal").reduce((a, s) => a + s.total_cents, 0);
  const income = cash + sumup + paypal;
  const spent = expenses.reduce((a, e) => a + e.amount_cents, 0);
  const discounts = valid.reduce((a, s) => a + (s.discount_cents ?? 0), 0);
  // Le vendite di soli omaggi (0 €) non abbassano lo scontrino medio
  const paid = valid.filter((s) => s.total_cents > 0).length;
  return {
    salesCount: valid.length,
    cancelledCount: sales.length - valid.length,
    /** Sconti concessi, omaggi compresi (vedi giftsGiven per toglierli) */
    discounts,
    /** Scontrino medio in centesimi delle vendite con incasso (0 se nessuna) */
    average: paid > 0 ? Math.round(income / paid) : 0,
    cash,
    sumup,
    paypal,
    income,
    spent,
    net: income - spent,
  };
}

export interface ProductSold {
  productId: number;
  name: string;
  qty: number;
  totalCents: number;
}

/** Pezzi venduti e incasso per prodotto (vendite non annullate), dal più venduto. */
export function productsSold(
  sales: {
    sale: { status: string };
    lines: { product_id: number; name: string; qty: number; total_cents: number }[];
  }[],
): ProductSold[] {
  const byId = new Map<number, ProductSold>();
  for (const { sale, lines } of sales) {
    if (sale.status !== "completed") continue;
    for (const l of lines) {
      const p = byId.get(l.product_id) ?? {
        productId: l.product_id,
        name: l.name,
        qty: 0,
        totalCents: 0,
      };
      p.qty += l.qty;
      p.totalCents += l.total_cents;
      byId.set(l.product_id, p);
    }
  }
  return [...byId.values()].sort(
    (a, b) => b.qty - a.qty || b.totalCents - a.totalCents || a.name.localeCompare(b.name, "it"),
  );
}

/** Omaggi delle vendite valide: pezzi regalati e loro valore a prezzo pieno. */
export function giftsGiven(
  sales: {
    sale: { status: string };
    lines: {
      qty: number;
      discount_type: string | null;
      discount_value: number | null;
      discount_cents: number;
    }[];
  }[],
): { pieces: number; valueCents: number } {
  let pieces = 0;
  let valueCents = 0;
  for (const { sale, lines } of sales) {
    if (sale.status !== "completed") continue;
    for (const l of lines) {
      if (l.discount_type !== "percent" || l.discount_value !== 100) continue;
      pieces += l.qty;
      valueCents += l.discount_cents;
    }
  }
  return { pieces, valueCents };
}

/** Incassato (vendite valide) e spese dell'evento, per la barra "spese coperte" in cassa. */
export async function getEventGoal(
  db: D1Database,
  eventId: string,
): Promise<{ income: number; spent: number }> {
  const row = await db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(total_cents), 0) FROM sales
           WHERE event_id = ? AND status = 'completed') AS income,
         (SELECT COALESCE(SUM(amount_cents), 0) FROM event_expenses WHERE event_id = ?) AS spent`,
    )
    .bind(eventId, eventId)
    .first<{ income: number; spent: number }>();
  return { income: row?.income ?? 0, spent: row?.spent ?? 0 };
}

export interface ExpenseCoverage {
  /** Percentuale delle spese coperta dall'incassato (0–100) */
  percent: number;
  covered: boolean;
  /** Quanto manca a coprire le spese (0 se coperte) */
  missing: number;
  /** Guadagno oltre le spese (0 se non ancora coperte) */
  profit: number;
}

/** Obiettivo del giorno: coprire le spese. Null se non ci sono spese registrate. */
export function expenseCoverage(income: number, spent: number): ExpenseCoverage | null {
  if (spent <= 0) return null;
  const covered = income >= spent;
  return {
    percent: covered ? 100 : Math.floor((income / spent) * 100),
    covered,
    missing: covered ? 0 : spent - income,
    profit: covered ? income - spent : 0,
  };
}
