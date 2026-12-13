import { z } from "zod";
import type { PosCategory, PosProduct } from "./catalog";
import type { D1Database } from "./db/d1";
import { eventStockStatements } from "./event-stock-repo";
import { parseEuroInput } from "./money";

/**
 * Prodotti creati solo per un evento: non esistono su WooCommerce e non ci vengono mai scritti.
 * In cassa hanno id negativo (−id della riga), così carrello, vendite e pezzi al banco
 * funzionano come per gli altri prodotti senza confondersi con gli id di WooCommerce.
 */
export interface EventProductRow {
  id: number;
  event_id: string;
  name: string;
  category: string;
  price_cents: number;
  created_at: string;
  created_by: number | null;
}

/** Massimo dei pezzi al banco per un prodotto dell'evento. */
export const MAX_EVENT_PRODUCT_QTY = 999;

/** Id in cassa del prodotto dell'evento (riga → id negativo). */
export const eventOnlyId = (rowId: number) => -rowId;
/** Riga su D1 di un id di cassa negativo. */
export const eventProductRowId = (posId: number) => -posId;
/** Gli id negativi sono prodotti dell'evento, mai WooCommerce. */
export const isEventOnlyId = (id: number) => id < 0;

const collator = new Intl.Collator("it-IT", { sensitivity: "base" });
const sameName = (a: string, b: string) => collator.compare(a.trim(), b.trim()) === 0;

/** Slug come quelli di WooCommerce: "Home Spray" → "home-spray". */
export const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Prodotto per la cassa. La categoria si aggancia per nome a quella di WooCommerce, se c'è:
 * così il prodotto finisce nello stesso gruppo del carico e della cassa.
 * Pezzi al banco sempre contati (riga assente = 0).
 */
export function toEventOnlyProduct(
  row: EventProductRow,
  eventStock: ReadonlyMap<number, number>,
  categories: readonly PosCategory[] = [],
): PosProduct {
  const id = eventOnlyId(row.id);
  const category = categories.find((c) => sameName(c.name, row.category)) ?? {
    id: 0,
    name: row.category,
    slug: slugify(row.category),
  };
  return {
    id,
    name: row.name,
    categories: [category],
    priceCents: row.price_cents,
    regularPriceCents: row.price_cents,
    onSale: false,
    imageUrl: null,
    productUrl: null,
    manageStock: false,
    stockTotal: null,
    eventStock: eventStock.get(id) ?? 0,
    homeStock: null,
    stockMismatch: false,
    isTestProduct: false,
    eventOnly: true,
  };
}

/** Categorie da proporre nel modulo: quelle dei prodotti in cassa, senza doppioni, in ordine. */
export function categoryChoices(products: readonly PosProduct[]): string[] {
  const out: string[] = [];
  for (const p of products) {
    const name = p.categories[0]?.name;
    if (name && !out.some((n) => sameName(n, name))) out.push(name);
  }
  return out.sort((a, b) => collator.compare(a, b));
}

const inputSchema = z.object({
  category: z
    .string()
    .trim()
    .min(1, "Scegli o scrivi la categoria")
    .max(40, "Nome della categoria troppo lungo"),
  name: z
    .string()
    .trim()
    .min(1, "Scrivi il nome del prodotto")
    .max(80, "Nome del prodotto troppo lungo"),
  price: z.string(),
  qty: z.string().optional(),
});

export interface EventProductInput {
  category: string;
  name: string;
  priceCents: number;
  /** Solo alla creazione */
  qty: number | null;
}

/** Valida i campi del modulo. withQty: i pezzi al banco sono richiesti (creazione). */
export function parseEventProductInput(
  data: { category?: unknown; name?: unknown; price?: unknown; qty?: unknown },
  withQty: boolean,
): { ok: true; value: EventProductInput } | { ok: false; error: string } {
  const r = inputSchema.safeParse({
    category: String(data.category ?? ""),
    name: String(data.name ?? ""),
    price: String(data.price ?? ""),
    qty: data.qty === undefined || data.qty === null ? undefined : String(data.qty),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  const priceCents = parseEuroInput(r.data.price);
  if (priceCents === null || priceCents <= 0) {
    return { ok: false, error: "Prezzo non valido: usa per esempio 12,50." };
  }
  let qty: number | null = null;
  if (withQty) {
    const t = (r.data.qty ?? "").trim();
    qty = /^\d{1,3}$/.test(t) ? Number(t) : NaN;
    if (!Number.isInteger(qty) || qty < 0 || qty > MAX_EVENT_PRODUCT_QTY) {
      return { ok: false, error: `Pezzi al banco non validi: da 0 a ${MAX_EVENT_PRODUCT_QTY}.` };
    }
  }
  return {
    ok: true,
    value: { category: r.data.category, name: r.data.name, priceCents, qty },
  };
}

export async function listEventProducts(
  db: D1Database,
  eventId: string,
): Promise<EventProductRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM event_products WHERE event_id = ? ORDER BY id")
    .bind(eventId)
    .all<EventProductRow>();
  return results;
}

/** Prodotti dell'evento pronti per la cassa. */
export async function eventOnlyProducts(
  db: D1Database,
  eventId: string,
  eventStock: ReadonlyMap<number, number>,
  categories: readonly PosCategory[] = [],
): Promise<PosProduct[]> {
  const rows = await listEventProducts(db, eventId);
  return rows.map((r) => toEventOnlyProduct(r, eventStock, categories));
}

export async function getEventProduct(
  db: D1Database,
  eventId: string,
  rowId: number,
): Promise<EventProductRow | null> {
  return db
    .prepare("SELECT * FROM event_products WHERE id = ? AND event_id = ?")
    .bind(rowId, eventId)
    .first<EventProductRow>();
}

/** Crea il prodotto e i suoi pezzi al banco. Restituisce l'id in cassa (negativo). */
export async function addEventProduct(
  db: D1Database,
  eventId: string,
  input: EventProductInput & { qty: number },
  createdBy: number | null = null,
): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO event_products (event_id, name, category, price_cents, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      eventId,
      input.name,
      input.category,
      input.priceCents,
      new Date().toISOString(),
      createdBy,
    )
    .first<{ id: number }>();
  const id = eventOnlyId(row!.id);
  await db.batch(eventStockStatements(db, eventId, [{ id, qty: input.qty }]));
  return id;
}

/** Cambia nome, categoria e prezzo (i pezzi al banco si cambiano dal carico). */
export async function updateEventProduct(
  db: D1Database,
  eventId: string,
  rowId: number,
  input: Omit<EventProductInput, "qty">,
) {
  await db
    .prepare(
      "UPDATE event_products SET name = ?, category = ?, price_cents = ? WHERE id = ? AND event_id = ?",
    )
    .bind(input.name, input.category, input.priceCents, rowId, eventId)
    .run();
}

/** Il prodotto compare in almeno una vendita (anche annullata): non si può più eliminare. */
export async function eventProductHasSales(db: D1Database, posId: number): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS x FROM sale_lines WHERE product_id = ? LIMIT 1")
    .bind(posId)
    .first();
  return row !== null;
}

/** Elimina il prodotto e i suoi pezzi al banco. */
export async function deleteEventProduct(db: D1Database, eventId: string, rowId: number) {
  await db.batch([
    db.prepare("DELETE FROM event_products WHERE id = ? AND event_id = ?").bind(rowId, eventId),
    ...eventStockStatements(db, eventId, [{ id: eventOnlyId(rowId), qty: null }]),
  ]);
}
