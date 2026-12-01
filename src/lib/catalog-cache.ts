import "server-only";
import { cache } from "react";
import { runInBackground } from "./background";
import { computeHomeStock, type ActiveEventState, type PosProduct } from "./catalog";
import type { D1Database } from "./db/d1";
import { getDb } from "./db/server";
import { getWooEnv, type WooEnv } from "./env";
import { loadPosSnapshot } from "./events";

/** Dati mostrati dalla cassa: prodotti ed evento attivo. */
export interface CatalogView {
  products: PosProduct[];
  event: ActiveEventState;
  testMode: boolean;
  /** Quando sono stati letti da WooCommerce (ms) */
  fetchedAt: number;
  /** Prodotti pubblicati esclusi dalla cassa perché senza prezzo (solo dopo una rilettura) */
  unpriced?: string[];
}

const KEY = "pos";
/** Sotto questa età la copia è considerata aggiornata. */
const FRESH_MS = 15_000;
/** Oltre questa età la copia non si mostra più: si rilegge WooCommerce prima di rispondere. */
const MAX_STALE_MS = 10 * 60_000;

async function readCache(db: D1Database): Promise<CatalogView | null> {
  const row = await db
    .prepare("SELECT data, fetched_at FROM catalog_cache WHERE key = ?")
    .bind(KEY)
    .first<{ data: string; fetched_at: number }>();
  if (!row) return null;
  try {
    return {
      ...(JSON.parse(row.data) as Omit<CatalogView, "fetchedAt">),
      fetchedAt: row.fetched_at,
    };
  } catch {
    return null;
  }
}

async function writeCache(db: D1Database, view: CatalogView) {
  const { products, event, testMode } = view;
  await db
    .prepare(
      `INSERT INTO catalog_cache (key, data, fetched_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at`,
    )
    .bind(KEY, JSON.stringify({ products, event, testMode }), view.fetchedAt)
    .run();
}

/** Rilegge WooCommerce e aggiorna la copia. */
export async function refreshCatalog(
  db: D1Database = getDb(),
  env: WooEnv = getWooEnv(),
): Promise<CatalogView> {
  const snap = await loadPosSnapshot(env, db);
  const view: CatalogView = {
    products: snap.products,
    event: snap.event,
    testMode: snap.testMode,
    fetchedAt: Date.now(),
  };
  await writeCache(db, view);
  return { ...view, unpriced: snap.unpriced };
}

/**
 * Catalogo per le pagine: dalla copia su D1 (veloce). Se è un po' vecchia la restituisce
 * comunque e la aggiorna dopo la risposta; se è troppo vecchia o assente rilegge subito.
 */
export const getCatalog = cache(async (): Promise<CatalogView> =>
  readCatalog(getDb(), getWooEnv()),
);

/** Stato dell'evento attivo (intestazione, pagina Eventi), dalla stessa copia. */
export const getActiveEventState = async (): Promise<ActiveEventState> =>
  (await getCatalog()).event;

async function readCatalog(db: D1Database, env: WooEnv): Promise<CatalogView> {
  const cached = await readCache(db).catch(() => null);
  const age = cached ? Date.now() - cached.fetchedAt : Infinity;
  if (cached && age < FRESH_MS) return cached;
  if (cached && age < MAX_STALE_MS) {
    runInBackground("Aggiornamento catalogo", () => refreshCatalog(db, env));
    return cached;
  }
  return refreshCatalog(db, env);
}

/** Dopo una modifica all'evento: la copia va rifatta (alla prossima lettura). */
export async function invalidateCatalog(db: D1Database = getDb()) {
  await db.prepare("DELETE FROM catalog_cache WHERE key = ?").bind(KEY).run();
}

/** Corregge la copia con i valori appena scritti (vendita, carico): niente attese. */
export async function patchCatalogStock(
  updates: { id: number; stockTotal?: number; eventStock?: number | null }[],
  db: D1Database = getDb(),
) {
  const cached = await readCache(db);
  if (!cached) return;
  const byId = new Map(updates.map((u) => [u.id, u]));
  const products = cached.products.map((p) => {
    const u = byId.get(p.id);
    if (!u) return p;
    const stockTotal = u.stockTotal !== undefined ? u.stockTotal : p.stockTotal;
    const eventStock = u.eventStock !== undefined ? u.eventStock : p.eventStock;
    return {
      ...p,
      stockTotal,
      eventStock,
      homeStock:
        p.manageStock && stockTotal !== null ? computeHomeStock(stockTotal, eventStock ?? 0) : null,
      stockMismatch: p.manageStock && (eventStock ?? 0) > Math.max(0, stockTotal ?? 0),
    };
  });
  await writeCache(db, { ...cached, products });
}
