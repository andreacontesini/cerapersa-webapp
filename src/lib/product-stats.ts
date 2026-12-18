import type { PosProduct } from "./catalog";
import type { D1Database } from "./db/d1";
import { slugify } from "./event-products";
import { decodeHtmlEntities } from "./html";
import type { OnlineOrder } from "./online-stats";

/**
 * Pezzi venduti per prodotto e categoria (Step 41): mercatini d'archivio (dai fogli di Andrea),
 * mercatini in cassa, vendite dirette e negozio online. Si contano solo i pezzi, mai gli
 * importi (l'archivio non li ha).
 */
export const CATEGORIES = [
  { key: "candele", label: "Candele" },
  { key: "spray", label: "Spray" },
  { key: "altro", label: "Altro" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];

export const isCategoryKey = (v: unknown): v is CategoryKey =>
  v === "candele" || v === "spray" || v === "altro";

/** Categorie WooCommerce → categorie delle statistiche. */
const WOO_CATEGORY: Record<string, CategoryKey> = {
  "candele-di-soia": "candele",
  "home-spray": "spray",
};

/**
 * Categoria di un prodotto del catalogo: dalla sua categoria WooCommerce; il resto (es. i
 * bastoncini di Palo Santo, "Altri prodotti") e i prodotti solo per l'evento sono "altro".
 */
export function categoryOf(p: Pick<PosProduct, "name" | "categories"> | undefined): CategoryKey {
  if (!p) return "altro";
  for (const c of p.categories) {
    const key = WOO_CATEGORY[c.slug];
    if (key) return key;
  }
  return "altro";
}

export interface ProductSale {
  year: number;
  category: CategoryKey;
  product: string;
  qty: number;
}

export interface ArchiveMarketRow {
  id: number;
  year: number;
  name: string;
  gross_cents: number;
  spent_cents: number | null;
  /** Primo giorno (AAAA-MM-GG); null = solo l'anno */
  date: string | null;
  /** Ultimo giorno, se più di uno */
  end_date: string | null;
}

export async function listArchiveMarkets(db: D1Database): Promise<ArchiveMarketRow[]> {
  const { results } = await db
    .prepare(
      "SELECT id, year, name, gross_cents, spent_cents, date, end_date FROM archive_markets ORDER BY year DESC, name",
    )
    .all<ArchiveMarketRow>();
  return results;
}

/** Pezzi dei mercatini d'archivio, per anno. */
export async function archiveProductSales(db: D1Database): Promise<ProductSale[]> {
  const { results } = await db
    .prepare(
      `SELECT m.year AS year, i.category AS category, i.product AS product, SUM(i.qty) AS qty
       FROM archive_market_items i JOIN archive_markets m ON m.id = i.market_id
       GROUP BY m.year, i.category, i.product`,
    )
    .all<ProductSale>();
  return results;
}

interface SoldLine {
  year: number;
  product_id: number;
  name: string;
  qty: number;
  /** Prodotto personalizzato: categoria scelta in cassa */
  category: string | null;
  /** Prodotto dell'evento: la sua categoria (nome, come in WooCommerce) */
  event_category: string | null;
}

/**
 * Pezzi venduti in cassa (mercatini e vendite dirette valide), per anno all'ora italiana
 * (a cavallo di Capodanno è ora solare: un'ora in più di UTC). Nome e categoria dal catalogo
 * attuale, così un prodotto rinominato resta uno solo.
 */
export async function appProductSales(
  db: D1Database,
  catalog: readonly Pick<PosProduct, "id" | "name" | "categories">[],
  guess: CategoryGuess = () => undefined,
): Promise<ProductSale[]> {
  const { results } = await db
    .prepare(
      `SELECT CAST(strftime('%Y', s.created_at, '+1 hour') AS INTEGER) AS year,
              l.product_id AS product_id, MAX(l.name) AS name, SUM(l.qty) AS qty,
              MAX(l.category) AS category, MAX(ep.category) AS event_category
       FROM sale_lines l JOIN sales s ON s.id = l.sale_id
       LEFT JOIN event_products ep ON l.product_id < 0 AND ep.id = -l.product_id
       WHERE s.status = 'completed'
       GROUP BY year, l.product_id`,
    )
    .all<SoldLine>();
  const byId = new Map(catalog.map((p) => [p.id, p]));
  return results.map((l) => {
    const p = byId.get(l.product_id);
    const name = p?.name ?? l.name;
    return {
      year: l.year,
      category: p ? categoryOf(p) : (offCatalogCategory(l) ?? guess(name) ?? "altro"),
      product: name,
      qty: l.qty,
    };
  });
}

/**
 * Prodotti senza WooCommerce (id negativo): la categoria scelta in cassa per un prodotto
 * personalizzato, altrimenti quella del prodotto dell'evento (es. "Home Spray" → spray).
 */
function offCatalogCategory(l: SoldLine): CategoryKey | undefined {
  if (isCategoryKey(l.category)) return l.category;
  if (l.event_category) return WOO_CATEGORY[slugify(l.event_category)] ?? "altro";
  return undefined;
}

/** Categoria per nome, per i prodotti che non sono più nel catalogo (dai pezzi già noti). */
export type CategoryGuess = (name: string) => CategoryKey | undefined;

/**
 * Prodotti eliminati dal negozio di cui Andrea ha indicato la categoria: prevalgono sulla
 * stima (es. African Tonka era sia candela sia spray; online era la candela).
 */
const CATEGORY_HINTS: Record<string, CategoryKey> = {
  "african tonka": "candele",
  "amber bloom": "candele",
  "caramel coffee": "candele",
  // Prodotto personalizzato della vendita diretta dell'8/12/2026 (prima della scelta in cassa)
  "cedro e quercia": "candele",
};

/**
 * Categoria più frequente per ogni nome (es. dall'archivio): "African Tonka" esiste come
 * candela e come spray, vince quella con più pezzi.
 */
export function categoryGuess(sales: readonly ProductSale[]): CategoryGuess {
  const counts = new Map<string, Map<CategoryKey, number>>();
  for (const s of sales) {
    const key = s.product.toLowerCase();
    const m = counts.get(key) ?? new Map<CategoryKey, number>();
    m.set(s.category, (m.get(s.category) ?? 0) + s.qty);
    counts.set(key, m);
  }
  return (name) => {
    const hint = CATEGORY_HINTS[name.toLowerCase()];
    if (hint) return hint;
    const m = counts.get(name.toLowerCase());
    if (!m) return undefined;
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
}

/**
 * Pezzi degli ordini online (copia delle Statistiche), per anno dell'ordine. Gli ordini
 * rimborsati non contano. Nome e categoria dal catalogo attuale; per i prodotti che non ci
 * sono più, il nome più recente con lo stesso id (i vecchi ordini hanno i nomi inglesi) e la
 * categoria indovinata dal nome.
 */
export function onlineProductSales(
  orders: Readonly<Record<number, readonly Pick<OnlineOrder, "status" | "items" | "createdAt">[]>>,
  catalog: readonly Pick<PosProduct, "id" | "name" | "categories">[],
  guess: CategoryGuess = () => undefined,
): ProductSale[] {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const all = Object.entries(orders).flatMap(([year, list]) =>
    list.map((o) => ({ year: Number(year), o })),
  );
  // Nome più recente per id (id 0 = prodotto eliminato: resta il nome della riga)
  const latest = new Map<number, { at: string; name: string }>();
  for (const { o } of all) {
    for (const item of o.items) {
      if (item.productId <= 0) continue;
      const prev = latest.get(item.productId);
      if (!prev || o.createdAt > prev.at)
        latest.set(item.productId, { at: o.createdAt, name: item.name });
    }
  }
  const out: ProductSale[] = [];
  for (const { year, o } of all) {
    if (o.status === "refunded") continue;
    for (const item of o.items) {
      const p = byId.get(item.productId);
      const name = decodeHtmlEntities(p?.name ?? latest.get(item.productId)?.name ?? item.name);
      out.push({
        year,
        category: p ? categoryOf(p) : (guess(name) ?? "altro"),
        product: name,
        qty: item.qty,
      });
    }
  }
  return out;
}

/** Somma le righe con stesso anno, categoria e prodotto (archivio e cassa insieme). */
export function mergeProductSales(...lists: readonly ProductSale[][]): ProductSale[] {
  const map = new Map<string, ProductSale>();
  for (const list of lists) {
    for (const s of list) {
      const key = `${s.year}|${s.category}|${s.product.toLowerCase()}`;
      const prev = map.get(key);
      if (prev) prev.qty += s.qty;
      else map.set(key, { ...s });
    }
  }
  return [...map.values()];
}
