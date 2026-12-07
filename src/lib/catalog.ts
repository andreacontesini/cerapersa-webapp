import { decodeHtmlEntities } from "./html";
import { priceToCents } from "./money";
import type { WooProduct } from "./woo/types";

export interface CpEvent {
  id: string;
  name: string;
  /** Data ISO "2026-12-08" */
  date: string;
}

export interface PosCategory {
  id: number;
  name: string;
  slug: string;
}

export interface PosProduct {
  id: number;
  name: string;
  categories: PosCategory[];
  /** Prezzo di vendita attuale (con eventuale saldo), in centesimi */
  priceCents: number;
  /** Prezzo pieno, in centesimi */
  regularPriceCents: number;
  onSale: boolean;
  imageUrl: string | null;
  /** Pagina del prodotto sul sito (si apre dalla cassa in una nuova scheda) */
  productUrl?: string | null;
  /** false = giacenza non gestita in WooCommerce: nessun totale, carico facoltativo */
  manageStock: boolean;
  /** Giacenza totale WooCommerce (casa + evento); null se non gestita */
  stockTotal: number | null;
  /**
   * Pezzi al banco. null solo per i prodotti senza giacenza gestita e non contati al carico:
   * in quel caso sono sempre vendibili.
   */
  eventStock: number | null;
  /** Casa = totale − evento, mai negativa; null se non gestita */
  homeStock: number | null;
  /** Giacenza evento maggiore del totale: dati incoerenti da sistemare */
  stockMismatch: boolean;
  isTestProduct: boolean;
  /** Prodotto creato solo per l'evento (non esiste su WooCommerce): id negativo */
  eventOnly?: boolean;
}

/** Prodotto vendibile senza limiti: giacenza non gestita e non contato al carico. */
export const isAlwaysAvailable = (p: Pick<PosProduct, "manageStock" | "eventStock">) =>
  !p.manageStock && p.eventStock === null;

/** Giacenza casa = totale − evento, mai negativa. */
export const computeHomeStock = (total: number, event: number): number =>
  Math.max(0, total - event);

/**
 * Prodotto per la cassa. I pezzi al banco arrivano da D1 (mappa idProdotto → pezzi):
 * per i prodotti con giacenza gestita l'assenza vale 0, per gli altri "non contato".
 */
export function toPosProduct(
  p: WooProduct,
  testProductId: number | null,
  eventStock: ReadonlyMap<number, number> = new Map(),
): PosProduct {
  const priceCents = priceToCents(p.price) ?? 0;
  const regularPriceCents = priceToCents(p.regular_price) ?? priceCents;
  const base = {
    id: p.id,
    name: decodeHtmlEntities(p.name),
    categories: p.categories.map((c) => ({ ...c, name: decodeHtmlEntities(c.name) })),
    priceCents,
    regularPriceCents,
    onSale: p.on_sale && priceCents < regularPriceCents,
    imageUrl: p.images[0]?.src ?? null,
    // Solo indirizzi web veri: il link si apre dalla cassa
    productUrl: p.permalink && /^https?:\/\//.test(p.permalink) ? p.permalink : null,
    isTestProduct: p.id === testProductId,
  };
  if (!p.manage_stock) {
    return {
      ...base,
      manageStock: false,
      stockTotal: null,
      eventStock: eventStock.has(p.id) ? eventStock.get(p.id)! : null,
      homeStock: null,
      stockMismatch: false,
    };
  }
  const total = p.stock_quantity ?? 0;
  const event = eventStock.get(p.id) ?? 0;
  return {
    ...base,
    manageStock: true,
    stockTotal: total,
    eventStock: event,
    homeStock: computeHomeStock(total, event),
    stockMismatch: event > Math.max(0, total),
  };
}

/**
 * Catalogo per le vendite dirette (a mercatino spento): niente pezzi al banco, conta solo la
 * giacenza totale di WooCommerce; i prodotti senza giacenza gestita sono sempre vendibili.
 */
export const directCatalog = (products: PosProduct[]): PosProduct[] =>
  products
    .filter((p) => !p.eventOnly)
    .map((p) => ({
      ...p,
      eventStock: null,
      homeStock: p.manageStock ? Math.max(0, p.stockTotal ?? 0) : null,
      stockMismatch: false,
    }));

/**
 * Griglia della cassa in vendita diretta: i pezzi vendibili sono la giacenza totale di WooCommerce
 * (al posto dei pezzi al banco); senza giacenza gestita, sempre vendibili.
 */
export const directSaleView = (products: PosProduct[]): PosProduct[] =>
  products
    .filter((p) => !p.eventOnly)
    .map((p) => ({
      ...p,
      eventStock: p.manageStock ? Math.max(0, p.stockTotal ?? 0) : null,
      stockMismatch: false,
    }));

/**
 * Prodotti che compaiono in cassa: semplici, pubblicati e con prezzo.
 * Il prodotto di test compare solo in modalità test ed è sempre escluso in produzione.
 */
export function isPosProduct(p: WooProduct, testProductId: number | null, testMode: boolean) {
  if (p.type !== "simple" || priceToCents(p.price) === null) return false;
  if (p.id === testProductId) return testMode;
  return p.status === "publish";
}

const collator = new Intl.Collator("it-IT", { sensitivity: "base", numeric: true });

/** "Altri prodotti" (o nessuna categoria) va in fondo all'elenco. */
const isOtherCategory = (p: PosProduct) => {
  const name = p.categories[0]?.name;
  return !name || /^altri/i.test(name);
};

/** Ordine della cassa: per categoria ("Altri prodotti" in fondo), poi per nome. */
export const compareProducts = (a: PosProduct, b: PosProduct) =>
  Number(isOtherCategory(a)) - Number(isOtherCategory(b)) ||
  collator.compare(a.categories[0]?.name ?? "", b.categories[0]?.name ?? "") ||
  collator.compare(a.name, b.name);

export function buildCatalog(
  products: WooProduct[],
  opts: { testProductId: number | null; testMode: boolean },
  eventStock: ReadonlyMap<number, number> = new Map(),
  /** Prodotti creati solo per l'evento, già pronti (vedi event-products.ts) */
  extra: PosProduct[] = [],
): PosProduct[] {
  return [
    ...products
      .filter((p) => isPosProduct(p, opts.testProductId, opts.testMode))
      .map((p) => toPosProduct(p, opts.testProductId, eventStock)),
    ...extra,
  ].sort(compareProducts);
}

/** Evento attivo (da D1). */
export type ActiveEventState = { status: "none" } | { status: "active"; event: CpEvent };

export const activeState = (event: CpEvent | null): ActiveEventState =>
  event ? { status: "active", event } : { status: "none" };
