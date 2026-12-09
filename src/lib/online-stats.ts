import type { D1Database } from "./db/d1";
import type { WooEnv } from "./env";
import { priceToCents } from "./money";
import type { OnlineYear } from "./stats";
import { isoDateInRome } from "./time";
import { wooGetAll } from "./woo/client";

/** Primo anno del negozio online: da qui si chiedono gli ordini a WooCommerce. */
export const ONLINE_FIRST_YEAR = 2024;
/** La copia su D1 si rinnova ogni settimana (o a richiesta dalla pagina). */
export const ONLINE_STATS_TTL_MS = 7 * 24 * 60 * 60_000;
/** Ordini pagati: gli stessi che WooCommerce conta nelle vendite nette. */
export const ONLINE_ORDER_STATUSES = ["processing", "completed", "on-hold", "refunded"];

const ORDER_FIELDS = [
  "id",
  "number",
  "status",
  "date_created",
  "total",
  "shipping_total",
  "total_tax",
  "discount_total",
  "refunds",
  "payment_method_title",
  "billing.first_name",
  "billing.last_name",
  "line_items",
].join(",");

/** Ordine come arriva da WooCommerce (solo i campi chiesti). */
export interface WooOrderSummary {
  id: number;
  number: string;
  status: string;
  date_created: string;
  total: string;
  shipping_total: string;
  total_tax: string;
  discount_total?: string;
  refunds?: { total: string }[];
  payment_method_title?: string;
  billing?: { first_name?: string; last_name?: string };
  line_items?: { product_id?: number; name?: string; quantity?: number }[];
}

/** Prodotto di un ordine online (per i pezzi venduti delle Statistiche). */
export interface OnlineOrderItem {
  productId: number;
  name: string;
  qty: number;
}

export interface OnlineOrder {
  id: number;
  number: string;
  /** Data dell'ordine, ora del negozio ("2025-12-23T14:58:17") */
  createdAt: string;
  status: string;
  /** Pagato dal cliente, spedizione compresa */
  totalCents: number;
  shippingCents: number;
  taxCents: number;
  /** Rimborsato (positivo) */
  refundedCents: number;
  /** Sconto (coupon), già escluso dal totale: solo informativo */
  discountCents: number;
  /** Come l'ha chiamato il negozio ("PayPal", "Carta di credito", ...) */
  paymentMethod: string | null;
  customer: string | null;
  /** Prodotti dell'ordine (vuoto per le copie salvate prima dello Step 41) */
  items: OnlineOrderItem[];
}

const cents = (v: string | undefined) => priceToCents(String(v ?? "0")) ?? 0;

export function parseOrder(o: WooOrderSummary): OnlineOrder {
  const name = [o.billing?.first_name, o.billing?.last_name]
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .join(" ");
  return {
    id: o.id,
    number: String(o.number),
    createdAt: o.date_created,
    status: o.status,
    totalCents: cents(o.total),
    shippingCents: cents(o.shipping_total),
    taxCents: cents(o.total_tax),
    refundedCents: Math.abs((o.refunds ?? []).reduce((s, r) => s + cents(r.total), 0)),
    discountCents: Math.abs(cents(o.discount_total)),
    paymentMethod: o.payment_method_title?.trim() || null,
    customer: name || null,
    items: (o.line_items ?? [])
      .filter((l) => (l.quantity ?? 0) > 0)
      .map((l) => ({
        productId: l.product_id ?? 0,
        name: (l.name ?? "").trim(),
        qty: l.quantity!,
      })),
  };
}

function parseItems(json: string | null): OnlineOrderItem[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? (v as OnlineOrderItem[]) : [];
  } catch {
    return [];
  }
}

/**
 * Totale effettivo dell'ordine: prodotti dopo sconti e rimborsi, senza spedizione e tasse
 * (le stesse vendite nette di WooCommerce). La somma sull'anno dà la riga "Negozio online".
 */
export const orderNetCents = (o: OnlineOrder) =>
  o.totalCents - o.shippingCents - o.taxCents - o.refundedCents;

/** Totale dell'anno a partire dagli ordini. */
export function yearFromOrders(year: number, orders: readonly OnlineOrder[]): OnlineYear {
  return {
    year,
    grossCents: orders.reduce((s, o) => s + orderNetCents(o), 0),
    ordersCount: orders.length,
  };
}

async function fetchYearOrders(year: number, env: WooEnv): Promise<OnlineOrder[]> {
  const raw = await wooGetAll<WooOrderSummary>(
    "orders",
    {
      after: `${year}-01-01T00:00:00`,
      before: `${year + 1}-01-01T00:00:00`,
      status: ONLINE_ORDER_STATUSES.join(","),
      _fields: ORDER_FIELDS,
    },
    env,
  );
  return raw.map(parseOrder);
}

/** Anni da chiedere: dal primo anno del negozio a quello in corso (ora italiana). */
export function onlineYears(today: string = isoDateInRome()): number[] {
  const current = Number(today.slice(0, 4));
  const out: number[] = [];
  for (let y = current; y >= ONLINE_FIRST_YEAR; y--) out.push(y);
  return out;
}

/** Rilegge da WooCommerce gli ordini di tutti gli anni e sostituisce la copia su D1. */
export async function refreshOnlineStats(
  db: D1Database,
  env: WooEnv,
  years: number[] = onlineYears(),
  now: number = Date.now(),
): Promise<OnlineYear[]> {
  const perYear = await Promise.all(years.map((y) => fetchYearOrders(y, env)));
  const stmts = years.flatMap((year, i) => {
    const orders = perYear[i];
    const total = yearFromOrders(year, orders);
    return [
      db.prepare("DELETE FROM online_shop_orders WHERE year = ?").bind(year),
      ...orders.map((o) =>
        db
          .prepare(
            `INSERT OR REPLACE INTO online_shop_orders (id, year, number, created_at, status, total_cents,
               shipping_cents, tax_cents, refunded_cents, discount_cents,
               payment_method, customer, items)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            o.id,
            year,
            o.number,
            o.createdAt,
            o.status,
            o.totalCents,
            o.shippingCents,
            o.taxCents,
            o.refundedCents,
            o.discountCents,
            o.paymentMethod,
            o.customer,
            JSON.stringify(o.items),
          ),
      ),
      db
        .prepare(
          `INSERT INTO online_sales_years (year, net_sales_cents, orders_count, fetched_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(year) DO UPDATE SET net_sales_cents = excluded.net_sales_cents,
             orders_count = excluded.orders_count, fetched_at = excluded.fetched_at`,
        )
        .bind(year, total.grossCents, total.ordersCount, now),
    ];
  });
  await db.batch(stmts);
  return perYear.map((orders, i) => yearFromOrders(years[i], orders));
}

export interface OnlineStats {
  years: OnlineYear[];
  /** Ordini per anno, dal più recente */
  orders: Record<number, OnlineOrder[]>;
  /** Aggiornamento più vecchio tra gli anni (ms); null se non c'è ancora una copia */
  fetchedAt: number | null;
  /** Manca un anno o la copia ha più di una settimana: la pagina la rinnova mostrando l'avviso */
  needsRefresh: boolean;
}

interface YearRow {
  year: number;
  net_sales_cents: number;
  orders_count: number;
  fetched_at: number;
}
interface OrderRow {
  id: number;
  year: number;
  number: string;
  created_at: string;
  status: string;
  total_cents: number;
  shipping_cents: number;
  tax_cents: number;
  refunded_cents: number;
  discount_cents: number;
  payment_method: string | null;
  customer: string | null;
  items: string | null;
}

/**
 * Negozio online per le Statistiche, solo dalla copia su D1: la pagina non aspetta mai
 * WooCommerce. Se la copia manca o è vecchia, needsRefresh chiede alla pagina di rinnovarla.
 */
export async function getOnlineStats(
  db: D1Database,
  opts: { today?: string; now?: number } = {},
): Promise<OnlineStats> {
  const years = onlineYears(opts.today);
  const now = opts.now ?? Date.now();
  const [{ results: yearRows }, { results: orderRows }] = await Promise.all([
    db
      .prepare("SELECT year, net_sales_cents, orders_count, fetched_at FROM online_sales_years")
      .all<YearRow>(),
    db.prepare("SELECT * FROM online_shop_orders ORDER BY created_at DESC").all<OrderRow>(),
  ]);
  const byYear = new Map(yearRows.map((r) => [r.year, r]));
  const present = years.filter((y) => byYear.has(y));
  const orders: Record<number, OnlineOrder[]> = {};
  for (const r of orderRows) {
    (orders[r.year] ??= []).push({
      id: r.id,
      number: r.number,
      createdAt: r.created_at,
      status: r.status,
      totalCents: r.total_cents,
      shippingCents: r.shipping_cents,
      taxCents: r.tax_cents,
      refundedCents: r.refunded_cents,
      discountCents: r.discount_cents,
      paymentMethod: r.payment_method,
      customer: r.customer,
      items: parseItems(r.items),
    });
  }
  const fetchedAt = present.length
    ? Math.min(...present.map((y) => byYear.get(y)!.fetched_at))
    : null;
  return {
    years: present.map((y) => {
      const r = byYear.get(y)!;
      return { year: y, grossCents: r.net_sales_cents, ordersCount: r.orders_count };
    }),
    orders,
    fetchedAt,
    needsRefresh:
      present.length < years.length || fetchedAt === null || now - fetchedAt > ONLINE_STATS_TTL_MS,
  };
}
