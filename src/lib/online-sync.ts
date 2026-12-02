import "server-only";
import type { D1Database } from "./db/d1";
import type { WooEnv } from "./env";
import { handleOnlineOrder, type WebhookOutcome } from "./online-service";
import { StockBusyError, withStockLock } from "./stock-lock";
import { pruneSystemLog, systemLog } from "./system-log";
import { claimTurn, getState, getStates, setState, setStateStatement } from "./sync-state";
import { wooGetAll, wooRequest } from "./woo/client";
import type { WooOrder } from "./woo/types";

/**
 * Rete di sicurezza per gli ordini online: i webhook restano la via veloce, ma WooCommerce
 * li disattiva da solo dopo alcune consegne fallite. Con un evento attivo, a intervalli:
 * - si rileggono gli ordini modificati di recente e si passano alla stessa logica del webhook
 *   (idempotente: un ordine già elaborato viene ignorato, uno perso viene recuperato);
 * - si controllano i webhook della cassa e si riattivano se non sono attivi.
 */

/** Ogni quanto si rileggono gli ordini (al massimo). */
export const ORDERS_INTERVAL_MS = 90_000;
/** Ogni quanto si controllano i webhook (al massimo). */
export const WEBHOOKS_INTERVAL_MS = 5 * 60_000;
/** Gli ordini dell'ultimo minuto si lasciano al webhook (meno elaborazioni in parallelo). */
export const SETTLE_MS = 60_000;
/** Sovrapposizione tra un controllo e l'altro: copre orologi non allineati. */
export const OVERLAP_MS = 5 * 60_000;
/** Oltre questo tempo senza un controllo riuscito la cassa mostra un avviso. */
export const STALE_MS = 10 * 60_000;

export const WEBHOOK_PATH = "/api/webhooks/woo";
const REQUIRED_WEBHOOKS = [
  { topic: "order.created", label: "Ordine creato" },
  { topic: "order.updated", label: "Ordine aggiornato" },
] as const;

const ORDER_FIELDS = "id,number,status,date_created_gmt,date_modified_gmt,line_items,billing";

const K = {
  ordersTurn: "orders_turn",
  webhooksTurn: "webhooks_turn",
  ordersOkAt: "orders_ok_at",
  ordersError: "orders_error",
  webhooks: "webhooks",
  cursor: (eventId: string) => `orders_cursor:${eventId}`,
};

/** Formato data accettato dai filtri di WooCommerce (GMT con dates_are_gmt). */
const wooDate = (ms: number) => new Date(ms).toISOString().slice(0, 19);

interface ActiveEventRow {
  id: string;
  created_at: string;
  activated_at: string | null;
}

const activeEvent = (db: D1Database) =>
  db
    .prepare("SELECT id, created_at, activated_at FROM events WHERE status = 'active' LIMIT 1")
    .first<ActiveEventRow>();

export interface OrdersSyncResult {
  checked: number;
  outcomes: Partial<Record<WebhookOutcome, number>>;
}

/** Rilegge gli ordini modificati dall'ultimo controllo e li elabora come il webhook. */
export async function syncOnlineOrders(
  db: D1Database,
  env: WooEnv,
  nowMs = Date.now(),
): Promise<OrdersSyncResult | null> {
  const event = await activeEvent(db);
  if (!event) return null;
  const activatedMs = Date.parse(event.activated_at ?? event.created_at);
  const cursor = await getState(db, K.cursor(event.id));
  const from = Math.max(activatedMs, cursor ? Date.parse(cursor) - OVERLAP_MS : activatedMs);
  const until = nowMs - SETTLE_MS;
  if (until <= from) return { checked: 0, outcomes: {} };

  const orders = await wooGetAll<WooOrder & { date_modified_gmt?: string }>(
    "orders",
    {
      modified_after: wooDate(from),
      modified_before: wooDate(until),
      dates_are_gmt: true,
      orderby: "modified",
      order: "asc",
      _fields: ORDER_FIELDS,
    },
    env,
  );
  orders.sort((a, b) => (a.date_modified_gmt ?? "").localeCompare(b.date_modified_gmt ?? ""));

  const outcomes: OrdersSyncResult["outcomes"] = {};
  const processAll = async () => {
    for (const order of orders) {
      // Un errore interrompe il giro senza spostare il punto di partenza: si ritenta al prossimo
      const outcome = await handleOnlineOrder(order, db, env);
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
      if (outcome === "applied" || outcome === "reverted") {
        // Il webhook non l'aveva portato: vale la pena saperlo
        await systemLog(db, {
          level: "warn",
          source: "ordini",
          message: `Ordine online n. ${order.number} recuperato dal controllo periodico (${
            outcome === "applied" ? "pezzi presi dal banco" : "pezzi rimessi al banco"
          }): il webhook non era arrivato`,
        });
      }
    }
  };
  // Con ordini da guardare si prende il blocco delle giacenze (aspettando una vendita in corso)
  if (orders.length > 0) {
    await withStockLock(db, { userName: null, operation: "online" }, processAll, {
      waitMs: 10_000,
    });
  }
  if (await getState(db, K.ordersError)) {
    await systemLog(db, {
      level: "info",
      source: "controlli",
      message: "Controllo degli ordini online di nuovo funzionante",
    });
  }
  await db.batch([
    setStateStatement(db, K.cursor(event.id), new Date(until).toISOString()),
    setStateStatement(db, K.ordersOkAt, new Date(nowMs).toISOString()),
    setStateStatement(db, K.ordersError, ""),
  ]);
  return { checked: orders.length, outcomes };
}

interface WooWebhook {
  id: number;
  name: string;
  status: "active" | "paused" | "disabled" | string;
  topic: string;
  delivery_url: string;
}

export interface WebhooksStatus {
  checkedAt: string;
  ok: boolean;
  /** Problema non risolto (webhook mancante o non riattivabile) */
  problem: string | null;
  /** Ultima riattivazione automatica */
  reactivatedAt: string | null;
  reactivated: string[];
}

const pathOf = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
};

/** Controlla i webhook della cassa su WooCommerce e riattiva quelli fermi. */
export async function checkWebhooks(
  db: D1Database,
  env: WooEnv,
  nowMs = Date.now(),
): Promise<WebhooksStatus> {
  const previous = parseJson<WebhooksStatus>(await getState(db, K.webhooks));
  const { data: hooks } = await wooRequest<WooWebhook[]>(
    "webhooks",
    { query: { per_page: 100, _fields: "id,name,status,topic,delivery_url" } },
    env,
  );
  const ours = hooks.filter((h) => pathOf(h.delivery_url) === WEBHOOK_PATH);
  const problems: string[] = [];
  const reactivated: string[] = [];

  for (const req of REQUIRED_WEBHOOKS) {
    const candidates = ours.filter((h) => h.topic === req.topic);
    if (candidates.some((h) => h.status === "active")) continue;
    if (candidates.length === 0) {
      problems.push(`il webhook "${req.label}" non esiste su WooCommerce`);
      continue;
    }
    const hook = candidates[0];
    try {
      await wooRequest(`webhooks/${hook.id}`, { method: "PUT", body: { status: "active" } }, env);
      reactivated.push(req.label);
      await systemLog(db, {
        level: "warn",
        source: "webhook",
        message: `Webhook "${req.label}" era ${hook.status === "paused" ? "in pausa" : "disattivato"} su WooCommerce: riattivato in automatico`,
      });
    } catch (e) {
      problems.push(
        `il webhook "${req.label}" è fermo e non si riattiva (${(e as Error).message})`,
      );
    }
  }

  const status: WebhooksStatus = {
    checkedAt: new Date(nowMs).toISOString(),
    ok: problems.length === 0,
    problem: problems.length > 0 ? capitalize(problems.join("; ")) : null,
    reactivatedAt:
      reactivated.length > 0 ? new Date(nowMs).toISOString() : (previous?.reactivatedAt ?? null),
    reactivated: reactivated.length > 0 ? reactivated : (previous?.reactivated ?? []),
  };
  // Nel registro solo quando il problema cambia (non a ogni controllo)
  if (status.problem && status.problem !== previous?.problem) {
    await systemLog(db, { level: "error", source: "webhook", message: status.problem });
  } else if (!status.problem && previous?.problem) {
    await systemLog(db, { level: "info", source: "webhook", message: "Webhook di nuovo a posto" });
  }
  await setState(db, K.webhooks, JSON.stringify(status));
  return status;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function parseJson<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

/**
 * Controlli periodici, avviati dal controllo della cassa ogni 30 s ma eseguiti al massimo
 * ogni ORDERS_INTERVAL_MS / WEBHOOKS_INTERVAL_MS (turno atomico su D1).
 * Restituisce true se i pezzi al banco possono essere cambiati (catalogo da rifare).
 */
export async function runOnlineChecks(
  db: D1Database,
  env: WooEnv,
  nowMs = Date.now(),
): Promise<boolean> {
  const [ordersTurn, webhooksTurn] = await Promise.all([
    claimTurn(db, K.ordersTurn, ORDERS_INTERVAL_MS, nowMs),
    claimTurn(db, K.webhooksTurn, WEBHOOKS_INTERVAL_MS, nowMs),
  ]);
  const [orders] = await Promise.all([
    ordersTurn
      ? syncOnlineOrders(db, env, nowMs).catch(async (e: Error) => {
          if (e instanceof StockBusyError) {
            // Giacenze occupate a lungo: non è un errore, si riprova al prossimo giro
            console.warn("Controllo degli ordini online rinviato: giacenze occupate");
            return null;
          }
          // Nel registro solo il primo errore di una serie (poi si riprova ogni 90 s)
          const previousError = await getState(db, K.ordersError);
          if (!previousError) {
            await systemLog(db, {
              level: "error",
              source: "controlli",
              message: `Controllo degli ordini online non riuscito: ${e.message}`,
              detail: e,
            });
          }
          await setState(
            db,
            K.ordersError,
            JSON.stringify({ at: new Date(nowMs).toISOString(), message: e.message }),
          );
          return null;
        })
      : null,
    webhooksTurn ? pruneSystemLog(db, nowMs).catch(() => {}) : null,
    webhooksTurn
      ? checkWebhooks(db, env, nowMs).catch(async (e: Error) => {
          await systemLog(db, {
            level: "warn",
            source: "controlli",
            message: `Controllo dei webhook non riuscito: ${e.message}`,
          });
          return null;
        })
      : null,
  ]);
  return Boolean(
    orders && ((orders.outcomes.applied ?? 0) > 0 || (orders.outcomes.reverted ?? 0) > 0),
  );
}

export interface OnlineStatus {
  /** Ultimo controllo degli ordini riuscito */
  ordersCheckedAt: string | null;
  /** Ultimo errore, se più recente dell'ultimo controllo riuscito */
  ordersError: { at: string; message: string } | null;
  webhooks: WebhooksStatus | null;
  /** Avviso da mostrare in cassa: gli ordini online non vengono controllati da troppo */
  warning: string | null;
}

/** Stato dei controlli, per la cassa e la pagina Eventi. */
export async function getOnlineStatus(db: D1Database, nowMs = Date.now()): Promise<OnlineStatus> {
  const [states, event] = await Promise.all([
    getStates(db, [K.ordersOkAt, K.ordersError, K.webhooks]),
    activeEvent(db),
  ]);
  const ordersCheckedAt = states.get(K.ordersOkAt) || null;
  const err = parseJson<{ at: string; message: string }>(states.get(K.ordersError) ?? null);
  const ordersError =
    err && (!ordersCheckedAt || Date.parse(err.at) > Date.parse(ordersCheckedAt)) ? err : null;
  const webhooks = parseJson<WebhooksStatus>(states.get(K.webhooks) ?? null);

  let warning: string | null = null;
  if (event && ordersError) {
    const since = Math.max(
      Date.parse(event.activated_at ?? event.created_at),
      ordersCheckedAt ? Date.parse(ordersCheckedAt) : 0,
    );
    if (nowMs - since > STALE_MS) {
      warning = `Non riesco a controllare gli ordini online: ${ordersError.message}`;
    }
  }
  return { ordersCheckedAt, ordersError, webhooks, warning };
}
