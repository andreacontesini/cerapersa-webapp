import "server-only";
import { runInBackground } from "./background";
import type { D1Database } from "./db/d1";
import type { WooEnv } from "./env";
import { priceToCents } from "./money";
import type { OnlineYear } from "./stats";
import { isoDateInRome } from "./time";
import { wooRequest } from "./woo/client";

/** Primo anno del negozio online: da qui si chiedono i totali a WooCommerce. */
export const ONLINE_FIRST_YEAR = 2024;
/** La copia su D1 si rinnova ogni settimana (una chiamata a WooCommerce per anno). */
export const ONLINE_STATS_TTL_MS = 7 * 24 * 60 * 60_000;

/** Risposta di reports/sales (una riga per il periodo chiesto). */
interface WooSalesReport {
  net_sales: string;
  total_orders: number;
}

/**
 * Vendite dell'anno sul negozio: "net_sales" di WooCommerce, cioè prodotti venduti dopo
 * sconti e rimborsi, senza spedizioni e tasse. Ordini in lavorazione, completati e in sospeso.
 */
export function parseSalesReport(
  year: number,
  data: WooSalesReport[] | WooSalesReport,
): OnlineYear {
  const row = Array.isArray(data) ? data[0] : data;
  return {
    year,
    grossCents: priceToCents(String(row?.net_sales ?? "0")) ?? 0,
    ordersCount: Number(row?.total_orders ?? 0) || 0,
  };
}

async function fetchOnlineYear(year: number, env: WooEnv): Promise<OnlineYear> {
  const { data } = await wooRequest<WooSalesReport[]>(
    "reports/sales",
    { query: { date_min: `${year}-01-01`, date_max: `${year}-12-31` } },
    env,
  );
  return parseSalesReport(year, data);
}

/** Anni da chiedere: dal primo anno del negozio a quello in corso (ora italiana). */
export function onlineYears(today: string = isoDateInRome()): number[] {
  const current = Number(today.slice(0, 4));
  const out: number[] = [];
  for (let y = current; y >= ONLINE_FIRST_YEAR; y--) out.push(y);
  return out;
}

interface CacheRow {
  year: number;
  net_sales_cents: number;
  orders_count: number;
  fetched_at: number;
}

async function readCache(db: D1Database): Promise<CacheRow[]> {
  const { results } = await db
    .prepare("SELECT year, net_sales_cents, orders_count, fetched_at FROM online_sales_years")
    .all<CacheRow>();
  return results;
}

/** Rilegge da WooCommerce tutti gli anni e aggiorna la copia. */
export async function refreshOnlineStats(
  db: D1Database,
  env: WooEnv,
  years: number[] = onlineYears(),
  now: number = Date.now(),
): Promise<OnlineYear[]> {
  const rows = await Promise.all(years.map((y) => fetchOnlineYear(y, env)));
  await db.batch(
    rows.map((r) =>
      db
        .prepare(
          `INSERT INTO online_sales_years (year, net_sales_cents, orders_count, fetched_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(year) DO UPDATE SET net_sales_cents = excluded.net_sales_cents,
             orders_count = excluded.orders_count, fetched_at = excluded.fetched_at`,
        )
        .bind(r.year, r.grossCents, r.ordersCount, now),
    ),
  );
  return rows;
}

export interface OnlineStats {
  years: OnlineYear[];
  /** WooCommerce non ha risposto e manca la copia di qualche anno */
  error: string | null;
}

/**
 * Totali del negozio online per le Statistiche: dalla copia su D1. Se è vecchia si mostra
 * comunque e si rinnova dopo la risposta; se manca un anno si chiede subito a WooCommerce.
 */
export async function getOnlineStats(
  db: D1Database,
  env: WooEnv,
  opts: { today?: string; now?: number; background?: typeof runInBackground } = {},
): Promise<OnlineStats> {
  const years = onlineYears(opts.today);
  const now = opts.now ?? Date.now();
  const cached = await readCache(db);
  const byYear = new Map(cached.map((c) => [c.year, c]));
  const fromCache = (): OnlineYear[] =>
    years
      .filter((y) => byYear.has(y))
      .map((y) => {
        const c = byYear.get(y)!;
        return { year: y, grossCents: c.net_sales_cents, ordersCount: c.orders_count };
      });

  if (years.every((y) => byYear.has(y))) {
    const stale = years.some((y) => now - byYear.get(y)!.fetched_at > ONLINE_STATS_TTL_MS);
    if (stale) {
      (opts.background ?? runInBackground)("Aggiornamento statistiche online", () =>
        refreshOnlineStats(db, env, years, now),
      );
    }
    return { years: fromCache(), error: null };
  }
  try {
    return { years: await refreshOnlineStats(db, env, years, now), error: null };
  } catch (e) {
    return { years: fromCache(), error: (e as Error).message };
  }
}
