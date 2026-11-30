import { z } from "zod";
import { decodeHtmlEntities } from "./html";
import { priceToCents } from "./money";
import type { WooMetaData, WooProduct } from "./woo/types";

export const META_EVENT_STOCK = "_cp_event_stock";
export const META_EVENT = "_cp_event";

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
}

export const getMeta = (meta: WooMetaData[], key: string): unknown =>
  meta.find((m) => m.key === key)?.value;

/** Giacenza evento dal metadato: null se assente o vuota, numero intero ≥ 0 altrimenti. */
export function readEventStockOptional(meta: WooMetaData[]): number | null {
  const raw = getMeta(meta, META_EVENT_STOCK);
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    return null;
  }
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim()) : NaN;
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** Giacenza evento dal metadato: assente, vuota o non valida → 0. */
export function readEventStock(meta: WooMetaData[]): number {
  return readEventStockOptional(meta) ?? 0;
}

/** Prodotto vendibile senza limiti: giacenza non gestita e non contato al carico. */
export const isAlwaysAvailable = (p: Pick<PosProduct, "manageStock" | "eventStock">) =>
  !p.manageStock && p.eventStock === null;

const eventSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** Evento dal metadato: assente, vuoto o non valido → null. Accetta oggetto o stringa JSON. */
export function readEvent(meta: WooMetaData[]): CpEvent | null {
  let raw = getMeta(meta, META_EVENT);
  if (typeof raw === "string") {
    if (!raw.trim().startsWith("{")) return null;
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const parsed = eventSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Giacenza casa = totale − evento, mai negativa. */
export const computeHomeStock = (total: number, event: number): number =>
  Math.max(0, total - event);

export function toPosProduct(p: WooProduct, testProductId: number | null): PosProduct {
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
    isTestProduct: p.id === testProductId,
  };
  if (!p.manage_stock) {
    return {
      ...base,
      manageStock: false,
      stockTotal: null,
      eventStock: readEventStockOptional(p.meta_data),
      homeStock: null,
      stockMismatch: false,
    };
  }
  const total = p.stock_quantity ?? 0;
  const event = readEventStock(p.meta_data);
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

export function buildCatalog(
  products: WooProduct[],
  opts: { testProductId: number | null; testMode: boolean },
): PosProduct[] {
  return products
    .filter((p) => isPosProduct(p, opts.testProductId, opts.testMode))
    .map((p) => toPosProduct(p, opts.testProductId))
    .sort(
      (a, b) =>
        Number(isOtherCategory(a)) - Number(isOtherCategory(b)) ||
        collator.compare(a.categories[0]?.name ?? "", b.categories[0]?.name ?? "") ||
        collator.compare(a.name, b.name),
    );
}

export type ActiveEventState =
  | { status: "none" }
  | { status: "active"; event: CpEvent }
  /** Prodotti con eventi diversi (salvataggio interrotto): da riparare */
  | { status: "conflict"; events: CpEvent[] };

/** L'evento attivo è quello scritto nei prodotti della cassa (metadato _cp_event). */
export function readActiveEvent(products: WooProduct[]): ActiveEventState {
  const byId = new Map<string, CpEvent>();
  for (const p of products) {
    const ev = readEvent(p.meta_data);
    if (ev) byId.set(ev.id, ev);
  }
  const events = [...byId.values()];
  if (events.length === 0) return { status: "none" };
  if (events.length === 1) return { status: "active", event: events[0] };
  return { status: "conflict", events };
}

/**
 * Prodotti su cui scrivere i dati dell'evento: tutti quelli della cassa.
 * In modalità test (allowlist non vuota) solo quelli permessi, per non toccare il sito live.
 */
export function eventWriteTargets(
  posProducts: WooProduct[],
  allowlist: readonly number[],
): number[] {
  const ids = posProducts.map((p) => p.id);
  if (allowlist.length === 0) return ids;
  const allowed = new Set(allowlist);
  return ids.filter((id) => allowed.has(id));
}
