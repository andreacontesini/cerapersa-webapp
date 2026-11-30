import {
  META_EVENT,
  META_EVENT_STOCK,
  readEvent,
  readEventStockOptional,
  type PosProduct,
} from "./catalog";
import type { WooProduct } from "./woo/types";

/** Riga inviata dalla pagina Carico. */
export interface LoadEntry {
  id: number;
  /** null = non contato (solo per prodotti senza giacenza gestita) */
  eventStock: number | null;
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
  updates: { id: number; eventStock: number | null }[];
  conflicts: LoadConflict[];
  errors: string[];
}

/** Massimo caricabile per i prodotti senza giacenza gestita (non hanno un totale). */
export const MAX_UNMANAGED_LOAD = 999;

/** Clamp di un valore digitato: intero tra 0 e il totale (o il massimo se non c'è un totale). */
export function clampLoad(value: number, total: number | null, managed = true): number {
  if (!Number.isFinite(value)) return 0;
  const max = managed ? Math.max(0, total ?? 0) : MAX_UNMANAGED_LOAD;
  return Math.min(Math.max(0, Math.trunc(value)), max);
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
      // Nessun totale su WooCommerce: quantità facoltativa, senza confronto col totale
      if (
        e.eventStock !== null &&
        (!Number.isInteger(e.eventStock) || e.eventStock < 0 || e.eventStock > MAX_UNMANAGED_LOAD)
      ) {
        plan.errors.push(`${p.name}: quantità non valida.`);
        continue;
      }
      if (e.eventStock === p.eventStock) continue;
      if (!writable(p.id)) {
        plan.errors.push(`${p.name}: in modalità test si può modificare solo il prodotto di test.`);
        continue;
      }
      plan.updates.push({ id: p.id, eventStock: e.eventStock });
      continue;
    }
    if (e.eventStock === null) {
      plan.errors.push(`${p.name}: indica quanti pezzi porti (anche 0).`);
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
  products.filter((p) => (p.eventStock ?? 0) > 0);

/**
 * Prodotti da ripulire alla chiusura: tutti quelli con giacenza evento o evento salvati,
 * anche se nel frattempo non sono più in cassa (es. tornati in bozza).
 */
export function closeTargets(products: WooProduct[], writable: (id: number) => boolean): number[] {
  return products
    .filter((p) => readEventStockOptional(p.meta_data) !== null || readEvent(p.meta_data) !== null)
    .map((p) => p.id)
    .filter(writable);
}

/** Alla chiusura la giacenza evento torna "non contata" (vuota) per tutti i prodotti. */
export const clearEventMeta = () => [
  { key: META_EVENT_STOCK, value: "" },
  { key: META_EVENT, value: "" },
];

/** Valore da salvare nel metadato: vuoto = non contato. */
export const eventStockMetaValue = (v: number | null) => (v === null ? "" : String(v));

/** Totale pezzi e prodotti al banco. */
export function loadSummary(values: Record<number, number | null>) {
  const counted = Object.values(values).filter((v): v is number => v !== null);
  const pieces = counted.reduce((a, b) => a + b, 0);
  const products = counted.filter((v) => v > 0).length;
  return { pieces, products };
}
