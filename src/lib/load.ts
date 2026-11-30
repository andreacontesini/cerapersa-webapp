import {
  META_EVENT,
  META_EVENT_STOCK,
  readEvent,
  readEventStock,
  type PosProduct,
} from "./catalog";
import type { WooProduct } from "./woo/types";

/** Riga inviata dalla pagina Carico. */
export interface LoadEntry {
  id: number;
  eventStock: number;
  /** Totale WooCommerce visto quando la pagina è stata caricata */
  expectedTotal: number | null;
}

export interface LoadConflict {
  id: number;
  name: string;
  expectedTotal: number | null;
  currentTotal: number | null;
}

export interface LoadPlan {
  updates: { id: number; eventStock: number }[];
  conflicts: LoadConflict[];
  errors: string[];
}

/** Clamp di un valore digitato: intero tra 0 e il totale. */
export function clampLoad(value: number, total: number | null): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, Math.trunc(value)), Math.max(0, total ?? 0));
}

/**
 * Confronta il carico richiesto con i dati attuali di WooCommerce.
 * - totale cambiato nel frattempo → conflitto (non si salva nulla, si avvisa)
 * - valori non validi o prodotti non modificabili → errore
 * - righe invariate → saltate
 */
export function planLoad(
  entries: LoadEntry[],
  current: PosProduct[],
  writable: (id: number) => boolean,
): LoadPlan {
  const byId = new Map(current.map((p) => [p.id, p]));
  const plan: LoadPlan = { updates: [], conflicts: [], errors: [] };
  for (const e of entries) {
    const p = byId.get(e.id);
    if (!p) {
      plan.errors.push(`Il prodotto #${e.id} non è più in cassa.`);
      continue;
    }
    if (!p.manageStock) {
      plan.errors.push(`${p.name}: la giacenza non è gestita, è sempre disponibile.`);
      continue;
    }
    if (p.stockTotal !== e.expectedTotal) {
      plan.conflicts.push({
        id: p.id,
        name: p.name,
        expectedTotal: e.expectedTotal,
        currentTotal: p.stockTotal,
      });
      continue;
    }
    if (!Number.isInteger(e.eventStock) || e.eventStock < 0) {
      plan.errors.push(`${p.name}: quantità non valida.`);
      continue;
    }
    if (e.eventStock > Math.max(0, p.stockTotal ?? 0)) {
      plan.errors.push(
        `${p.name}: non puoi portare ${e.eventStock} pezzi, il totale è ${p.stockTotal ?? 0}.`,
      );
      continue;
    }
    if (e.eventStock === p.eventStock) continue;
    if (!writable(p.id)) {
      plan.errors.push(`${p.name}: in modalità test si può modificare solo il prodotto di test.`);
      continue;
    }
    plan.updates.push({ id: p.id, eventStock: e.eventStock });
  }
  return plan;
}

/** Prodotti con pezzi ancora al banco: da riportare a casa alla chiusura. */
export const remainingAtEvent = (products: PosProduct[]) =>
  products.filter((p) => p.manageStock && (p.eventStock ?? 0) > 0);

/**
 * Prodotti da ripulire alla chiusura: tutti quelli con giacenza evento o evento salvati,
 * anche se nel frattempo non sono più in cassa (es. tornati in bozza).
 */
export function closeTargets(products: WooProduct[], writable: (id: number) => boolean): number[] {
  return products
    .filter((p) => readEventStock(p.meta_data) > 0 || readEvent(p.meta_data) !== null)
    .map((p) => p.id)
    .filter(writable);
}

export const clearEventMeta = () => [
  { key: META_EVENT_STOCK, value: "0" },
  { key: META_EVENT, value: "" },
];

/** Totale pezzi e prodotti al banco. */
export function loadSummary(values: Record<number, number>) {
  const pieces = Object.values(values).reduce((a, b) => a + b, 0);
  const products = Object.values(values).filter((v) => v > 0).length;
  return { pieces, products };
}
