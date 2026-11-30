import "server-only";
import { cache } from "react";
import { openAlerts, type AlertRow } from "./alerts-repo";
import { getDb } from "./db/server";
import { getWooEnv, type WooEnv } from "./env";
import {
  buildCatalog,
  eventWriteTargets,
  isPosProduct,
  META_EVENT,
  readActiveEvent,
  type ActiveEventState,
  type CpEvent,
  type PosProduct,
} from "./catalog";
import { batchUpdateProducts, fetchProducts } from "./woo/client";
import { isTestMode } from "./woo/guard";
import type { WooProduct } from "./woo/types";

/** Prodotti che compaiono in cassa (dati grezzi WooCommerce). */
export async function fetchPosRawProducts(env: WooEnv = getWooEnv()): Promise<WooProduct[]> {
  const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
  const raw = await fetchProducts(env);
  return raw.filter((p) => isPosProduct(p, env.WOO_TEST_PRODUCT_ID, testMode));
}

/**
 * Evento attivo, letto dai prodotti della cassa. Deduplicato solo all'interno della stessa
 * richiesta (React cache): nessuna cache tra richieste, così dopo una modifica è subito aggiornato.
 */
export const getActiveEventState = cache(async (): Promise<ActiveEventState> =>
  readActiveEvent(await fetchPosRawProducts()),
);

/**
 * Scrive l'evento (o null = nessun evento) su tutti i prodotti della cassa con un solo batch.
 * In modalità test scrive solo sui prodotti permessi da WOO_WRITE_ALLOWLIST.
 */
export async function writeEventToProducts(event: CpEvent | null, env: WooEnv = getWooEnv()) {
  const pos = await fetchPosRawProducts(env);
  const targets = eventWriteTargets(pos, env.WOO_WRITE_ALLOWLIST);
  if (targets.length === 0) return { updated: 0 };
  await batchUpdateProducts(
    targets.map((id) => ({ id, meta_data: [{ key: META_EVENT, value: event ?? "" }] })),
    env,
  );
  return { updated: targets.length };
}

/** In modalità test si può scrivere solo sui prodotti dell'allowlist. */
export const writableFor =
  (env: WooEnv) =>
  (id: number): boolean =>
    env.WOO_WRITE_ALLOWLIST.length === 0 || env.WOO_WRITE_ALLOWLIST.includes(id);

export interface PosSnapshot {
  /** Tutti i prodotti WooCommerce (anche bozze): servono per ripulire alla chiusura */
  raw: WooProduct[];
  /** Prodotti della cassa, pronti per l'interfaccia */
  products: PosProduct[];
  event: ActiveEventState;
  testMode: boolean;
}

/** Fotografia aggiornata di prodotti ed evento, letta al momento da WooCommerce. */
export async function loadPosSnapshot(env: WooEnv = getWooEnv()): Promise<PosSnapshot> {
  const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
  const raw = await fetchProducts(env);
  const opts = { testProductId: env.WOO_TEST_PRODUCT_ID, testMode };
  const posRaw = raw.filter((p) => isPosProduct(p, opts.testProductId, testMode));
  return { raw, products: buildCatalog(raw, opts), event: readActiveEvent(posRaw), testMode };
}

/** Avvisi di ordini online non ancora gestiti per l'evento (bloccano la chiusura). */
export async function pendingOnlineAlerts(eventId: string): Promise<AlertRow[]> {
  return openAlerts(getDb(), eventId);
}
