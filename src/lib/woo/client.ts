import "server-only";
import { getWooEnv, type WooEnv } from "@/lib/env";
import { describeHttpError, WooError } from "./errors";
import { assertWriteAllowed } from "./guard";
import type { WooProduct } from "./types";

type QueryValue = string | number | boolean | undefined;
type Method = "GET" | "POST" | "PUT" | "DELETE";

export interface WooRequestOptions {
  method?: Method;
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Timeout per singolo tentativo (ms) */
  timeoutMs?: number;
  /** Nuovi tentativi su errori temporanei. Default: sì per GET/PUT/DELETE, no per POST (es. creazione ordini). */
  retry?: boolean;
}

export interface WooResponse<T> {
  data: T;
  headers: Headers;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [400, 1200];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function buildUrl(env: WooEnv, path: string, query?: Record<string, QueryValue>) {
  const url = new URL(`${env.WOO_BASE_URL}/wp-json/wc/v3/${path.replace(/^\/+/, "")}`);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  return url;
}

async function attempt<T>(
  env: WooEnv,
  path: string,
  opts: WooRequestOptions,
): Promise<WooResponse<T>> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let res: Response;
  try {
    res = await fetch(buildUrl(env, path, opts.query), {
      method: opts.method ?? "GET",
      headers: {
        Authorization: `Basic ${btoa(`${env.WOO_CONSUMER_KEY}:${env.WOO_CONSUMER_SECRET}`)}`,
        Accept: "application/json",
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      // Un redirect (es. senza "www") farebbe perdere le credenziali: meglio un errore chiaro.
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const isTimeout = e instanceof DOMException && e.name === "TimeoutError";
    throw new WooError(
      isTimeout
        ? `WooCommerce non ha risposto entro ${timeoutMs / 1000} secondi`
        : "Impossibile raggiungere WooCommerce: controlla la connessione",
      0,
    );
  }

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get("location") ?? "?";
    throw new WooError(
      `WOO_BASE_URL fa un redirect verso ${location}: imposta direttamente quell'indirizzo`,
      res.status,
    );
  }

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    if (res.ok)
      throw new WooError("Risposta di WooCommerce non leggibile (non è JSON)", res.status);
  }

  if (!res.ok) {
    const err = (json ?? {}) as { code?: string; message?: string };
    throw new WooError(describeHttpError(res.status, err.message), res.status, err.code);
  }
  return { data: json as T, headers: res.headers };
}

/** Chiamata alla WooCommerce REST API v3 (solo lato server). */
export async function wooRequest<T>(
  path: string,
  opts: WooRequestOptions = {},
  env: WooEnv = getWooEnv(),
): Promise<WooResponse<T>> {
  const method = opts.method ?? "GET";
  const retry = opts.retry ?? method !== "POST";
  const delays = retry ? RETRY_DELAYS_MS : [];
  for (let i = 0; ; i++) {
    try {
      return await attempt<T>(env, path, opts);
    } catch (e) {
      if (!(e instanceof WooError) || !e.retryable || i >= delays.length) throw e;
      await sleep(delays[i]);
    }
  }
}

/** Legge tutte le pagine di una lista (per_page=100) usando l'intestazione X-WP-TotalPages. */
export async function wooGetAll<T>(
  path: string,
  query: Record<string, QueryValue> = {},
  env: WooEnv = getWooEnv(),
): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const { data, headers } = await wooRequest<T[]>(
      path,
      { query: { ...query, per_page: 100, page } },
      env,
    );
    all.push(...data);
    const totalPages = Number(headers.get("x-wp-totalpages") ?? "1");
    if (page >= totalPages || data.length === 0) return all;
  }
}

/** Campi richiesti per i prodotti: riduce la risposta e il lavoro di CPU sul Worker. */
export const PRODUCT_FIELDS = [
  "id",
  "name",
  "status",
  "type",
  "price",
  "regular_price",
  "sale_price",
  "on_sale",
  "manage_stock",
  "stock_quantity",
  "stock_status",
  "categories",
  "images",
  "meta_data",
  "permalink",
].join(",");

export function fetchProducts(env: WooEnv = getWooEnv()): Promise<WooProduct[]> {
  // "any": serve anche il prodotto di test se fosse privato; il filtro vero è in catalog.ts
  return wooGetAll<WooProduct>("products", { status: "any", _fields: PRODUCT_FIELDS }, env);
}

export type ProductUpdate = { id: number } & Partial<
  Pick<WooProduct, "meta_data" | "stock_quantity">
>;

/**
 * Aggiornamento multiplo di prodotti (POST /products/batch), protetto da WOO_WRITE_ALLOWLIST.
 * Massimo 100 prodotti per chiamata (limite WooCommerce).
 */
export async function batchUpdateProducts(
  updates: ProductUpdate[],
  env: WooEnv = getWooEnv(),
): Promise<WooProduct[]> {
  assertWriteAllowed(
    updates.map((u) => u.id),
    env.WOO_WRITE_ALLOWLIST,
  );
  const results: WooProduct[] = [];
  for (let i = 0; i < updates.length; i += 100) {
    const { data } = await wooRequest<{
      update?: (WooProduct & { error?: { message: string } })[];
    }>(
      "products/batch",
      // Aggiornare con gli stessi valori è idempotente: si può ritentare
      { method: "POST", body: { update: updates.slice(i, i + 100) }, retry: true },
      env,
    );
    for (const p of data.update ?? []) {
      if (p.error)
        throw new WooError(`Aggiornamento del prodotto #${p.id} fallito: ${p.error.message}`, 400);
      results.push(p);
    }
  }
  return results;
}
