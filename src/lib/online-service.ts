import "server-only";
import { buildCatalog } from "./catalog";
import {
  eventStockStatements,
  getActiveEvent,
  getEventStock,
  setEventStock,
} from "./event-stock-repo";
import type { D1Database } from "./db/d1";
import { getWooEnv, type WooEnv } from "./env";
import { getOnlineOrder, type OnlineOrderRow } from "./alerts-repo";
import {
  REVERT_STATUSES,
  shortCustomerName,
  STOCK_REDUCED_STATUSES,
  takeFromEvent,
} from "./online-orders";
import { PRODUCT_FIELDS, wooGetAll } from "./woo/client";
import { isTestMode } from "./woo/guard";
import type { WooOrder, WooProduct } from "./woo/types";

export type WebhookOutcome =
  | "ignored-status"
  | "no-event"
  | "already"
  | "applied"
  | "nothing-to-take"
  | "reverted"
  | "not-tracked";

type Targets = Record<string, number>;

const toUpdates = (t: Targets) => Object.entries(t).map(([id, qty]) => ({ id: Number(id), qty }));

function fetchProducts(ids: number[], env: WooEnv) {
  return wooGetAll<WooProduct>(
    "products",
    { include: ids.join(","), status: "any", _fields: PRODUCT_FIELDS },
    env,
  );
}

const now = () => new Date().toISOString();

/**
 * Elabora un ordine online ricevuto dal webhook.
 * - ordine pagato/confermato durante un evento: se a casa non c'erano abbastanza pezzi, li prende
 *   dal banco (scala i pezzi al banco) e crea gli avvisi "Metti da parte"
 * - ordine annullato/rimborsato: rimette al banco i pezzi presi e avvisa
 * Ogni ordine viene elaborato una sola volta (tabella online_orders).
 */
export async function handleOnlineOrder(
  order: WooOrder,
  db: D1Database,
  env: WooEnv = getWooEnv(),
): Promise<WebhookOutcome> {
  if (REVERT_STATUSES.has(order.status)) return revertOrder(order, db);
  if (!STOCK_REDUCED_STATUSES.has(order.status)) return "ignored-status";

  const existing = await getOnlineOrder(db, order.id);
  if (existing) {
    // Presa in carico interrotta: si riapplicano gli stessi valori finali
    if (existing.state === "pending") {
      const targets = JSON.parse(existing.targets) as Targets;
      await db.batch([
        ...eventStockStatements(db, existing.event_id, toUpdates(targets)),
        db.prepare("UPDATE online_orders SET state = 'applied' WHERE order_id = ?").bind(order.id),
      ]);
      return "applied";
    }
    return "already";
  }

  const qtyById = new Map<number, number>();
  for (const l of order.line_items) {
    if (l.product_id) qtyById.set(l.product_id, (qtyById.get(l.product_id) ?? 0) + l.quantity);
  }
  if (qtyById.size === 0) return "nothing-to-take";

  const active = await getActiveEvent(db);
  if (!active) return "no-event";
  const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
  const [raw, stock] = await Promise.all([
    fetchProducts([...qtyById.keys()], env),
    getEventStock(db, active.id),
  ]);
  const products = buildCatalog(raw, { testProductId: env.WOO_TEST_PRODUCT_ID, testMode }, stock);
  const event = { status: "active" as const, event: active };
  const taken: Targets = {};
  const targets: Targets = {};
  for (const p of products) {
    const qty = qtyById.get(p.id) ?? 0;
    // Solo prodotti con giacenza WooCommerce e pezzi al banco contati
    if (!p.manageStock || p.eventStock === null || p.stockTotal === null) continue;
    const take = takeFromEvent({
      orderedQty: qty,
      totalAfter: p.stockTotal,
      eventStock: p.eventStock,
    });
    if (take > 0) {
      taken[String(p.id)] = take;
      targets[String(p.id)] = p.eventStock - take;
    }
  }

  // Presa in carico: se due notifiche arrivano insieme, solo la prima procede
  try {
    await db
      .prepare(
        `INSERT INTO online_orders (order_id, order_number, event_id, state, taken_from_event, targets, processed_at)
         VALUES (?, ?, ?, 'pending', ?, ?, ?)`,
      )
      .bind(
        order.id,
        order.number,
        event.event.id,
        JSON.stringify(taken),
        JSON.stringify(targets),
        now(),
      )
      .run();
  } catch {
    return "already";
  }

  if (Object.keys(taken).length === 0) {
    await db
      .prepare("UPDATE online_orders SET state = 'applied' WHERE order_id = ?")
      .bind(order.id)
      .run();
    return "nothing-to-take";
  }

  const customer = shortCustomerName(order.billing?.first_name, order.billing?.last_name);
  const names = new Map(products.map((p) => [String(p.id), p.name]));
  await db.batch([
    ...eventStockStatements(db, event.event.id, toUpdates(targets)),
    db.prepare("UPDATE online_orders SET state = 'applied' WHERE order_id = ?").bind(order.id),
    ...Object.entries(taken).map(([id, qty]) =>
      db
        .prepare(
          `INSERT INTO online_alerts (order_id, order_number, customer_name, product_id, product_name, qty, kind, event_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'set_aside', ?, ?)`,
        )
        .bind(
          order.id,
          order.number,
          customer,
          Number(id),
          names.get(id) ?? `#${id}`,
          qty,
          event.event.id,
          now(),
        ),
    ),
  ]);
  return "applied";
}

async function revertOrder(order: WooOrder, db: D1Database): Promise<WebhookOutcome> {
  const row: OnlineOrderRow | null = await getOnlineOrder(db, order.id);
  if (!row || row.state === "reverted") return row ? "already" : "not-tracked";
  const taken = JSON.parse(row.taken_from_event) as Targets;
  const ids = Object.keys(taken).map(Number);

  // Si rimettono al banco solo se l'evento è ancora quello attivo
  if (ids.length > 0) {
    const active = await getActiveEvent(db);
    if (active && active.id === row.event_id) {
      const stock = await getEventStock(db, active.id);
      const targets: Targets = {};
      for (const id of ids) {
        if (stock.has(id)) targets[String(id)] = stock.get(id)! + taken[String(id)];
      }
      await setEventStock(db, active.id, toUpdates(targets));
      // Avvisi non ancora gestiti: non serve più mettere da parte; se già messi da parte: rimetterli al banco
      const { results: alerts } = await db
        .prepare("SELECT * FROM online_alerts WHERE order_id = ? AND kind = 'set_aside'")
        .bind(order.id)
        .all<{
          id: number;
          product_id: number;
          product_name: string;
          qty: number;
          customer_name: string | null;
          handled_at: string | null;
        }>();
      await db.batch([
        db
          .prepare(
            "UPDATE online_orders SET state = 'reverted', reverted_at = ? WHERE order_id = ?",
          )
          .bind(now(), order.id),
        ...alerts
          .filter((a) => a.handled_at === null)
          .map((a) =>
            db.prepare("UPDATE online_alerts SET handled_at = ? WHERE id = ?").bind(now(), a.id),
          ),
        ...alerts
          .filter((a) => a.handled_at !== null)
          .map((a) =>
            db
              .prepare(
                `INSERT INTO online_alerts (order_id, order_number, customer_name, product_id, product_name, qty, kind, event_id, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, 'return', ?, ?)`,
              )
              .bind(
                order.id,
                order.number,
                a.customer_name,
                a.product_id,
                a.product_name,
                a.qty,
                row.event_id,
                now(),
              ),
          ),
      ]);
      return "reverted";
    }
  }
  await db
    .prepare("UPDATE online_orders SET state = 'reverted', reverted_at = ? WHERE order_id = ?")
    .bind(now(), order.id)
    .run();
  return "reverted";
}
