import "server-only";
import { openAlerts, type AlertRow } from "./alerts-repo";
import {
  activeState,
  buildCatalog,
  type ActiveEventState,
  type PosCategory,
  type PosProduct,
} from "./catalog";
import type { D1Database } from "./db/d1";
import { getDb } from "./db/server";
import { priceToCents } from "./money";
import { getWooEnv, type WooEnv } from "./env";
import { eventOnlyProducts, isEventOnlyId } from "./event-products";
import { getActiveEvent, getEventStock, setEventStock } from "./event-stock-repo";
import { insertEvent } from "./events-repo";
import {
  hasLegacyMeta,
  LEGACY_META_EVENT,
  LEGACY_META_EVENT_STOCK,
  readLegacyEvent,
  readLegacyEventStock,
} from "./legacy-event-meta";
import { batchUpdateProducts, fetchProducts } from "./woo/client";
import { isTestMode } from "./woo/guard";
import type { WooProduct } from "./woo/types";

/**
 * In modalità test si può scrivere solo sui prodotti dell'allowlist. I prodotti creati solo per
 * l'evento non sono su WooCommerce: sempre modificabili.
 */
export const writableFor =
  (env: WooEnv) =>
  (id: number): boolean =>
    isEventOnlyId(id) ||
    env.WOO_WRITE_ALLOWLIST.length === 0 ||
    env.WOO_WRITE_ALLOWLIST.includes(id);

export interface PosSnapshot {
  /** Prodotti della cassa, pronti per l'interfaccia */
  products: PosProduct[];
  event: ActiveEventState;
  testMode: boolean;
  /** Prodotti pubblicati che non compaiono in cassa perché senza prezzo (per la prova generale) */
  unpriced: string[];
}

/**
 * Importa una sola volta evento e pezzi al banco dal vecchio formato (metadati dei prodotti)
 * in D1, poi ripulisce i prodotti. Dopo l'importazione non fa più nulla.
 */
async function importLegacyEventMeta(raw: WooProduct[], db: D1Database, env: WooEnv) {
  const withMeta = raw.filter((p) => hasLegacyMeta(p.meta_data));
  if (withMeta.length === 0) return;
  let active = await getActiveEvent(db);
  const legacy = withMeta.map((p) => readLegacyEvent(p.meta_data)).find((e) => e !== null) ?? null;
  if (!active && legacy) {
    await insertEvent(db, { ...legacy, location: null, status: "active" }).catch(() => {});
    active = await getActiveEvent(db);
  }
  if (active) {
    const stock = withMeta
      .map((p) => ({ id: p.id, qty: readLegacyEventStock(p.meta_data) }))
      .filter((s) => s.qty !== null);
    await setEventStock(db, active.id, stock);
  }
  const writable = writableFor(env);
  const toClean = withMeta.filter((p) => writable(p.id));
  if (toClean.length > 0) {
    await batchUpdateProducts(
      toClean.map((p) => ({
        id: p.id,
        meta_data: [
          { key: LEGACY_META_EVENT, value: "" },
          { key: LEGACY_META_EVENT_STOCK, value: "" },
        ],
      })),
      env,
    );
  }
}

/** Fotografia aggiornata: prodotti da WooCommerce, evento attivo e pezzi al banco da D1. */
export async function loadPosSnapshot(
  env: WooEnv = getWooEnv(),
  db: D1Database = getDb(),
): Promise<PosSnapshot> {
  const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
  const raw = await fetchProducts(env);
  await importLegacyEventMeta(raw, db, env).catch((e) =>
    console.error("Importazione evento dai prodotti non riuscita", e),
  );
  const event = await getActiveEvent(db);
  const stock = event ? await getEventStock(db, event.id) : new Map<number, number>();
  const opts = { testProductId: env.WOO_TEST_PRODUCT_ID, testMode };
  // Prodotti creati solo per l'evento: nella categoria WooCommerce con lo stesso nome, se c'è
  const categories = new Map<string, PosCategory>();
  for (const p of buildCatalog(raw, opts)) {
    for (const c of p.categories) categories.set(c.name, c);
  }
  const extra = event ? await eventOnlyProducts(db, event.id, stock, [...categories.values()]) : [];
  return {
    products: buildCatalog(raw, opts, stock, extra),
    event: activeState(event),
    testMode,
    unpriced: raw
      .filter(
        (p) =>
          p.status === "publish" &&
          p.type === "simple" &&
          p.id !== env.WOO_TEST_PRODUCT_ID &&
          priceToCents(p.price) === null,
      )
      .map((p) => p.name),
  };
}

/** Avvisi di ordini online non ancora gestiti per l'evento (bloccano la chiusura). */
export async function pendingOnlineAlerts(eventId: string): Promise<AlertRow[]> {
  return openAlerts(getDb(), eventId);
}
