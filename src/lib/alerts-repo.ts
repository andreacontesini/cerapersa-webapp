import type { D1Database } from "./db/d1";

export interface AlertRow {
  id: number;
  order_id: number;
  order_number: string;
  customer_name: string | null;
  product_id: number;
  product_name: string;
  qty: number;
  kind: "set_aside" | "return";
  event_id: string;
  created_at: string;
  handled_at: string | null;
}

export interface OnlineOrderRow {
  order_id: number;
  order_number: string;
  event_id: string;
  state: "pending" | "applied" | "reverted";
  taken_from_event: string;
  targets: string;
  processed_at: string;
  reverted_at: string | null;
}

/** Avvisi ancora da gestire per l'evento. */
export async function openAlerts(db: D1Database, eventId: string): Promise<AlertRow[]> {
  const { results } = await db
    .prepare(
      "SELECT * FROM online_alerts WHERE event_id = ? AND handled_at IS NULL ORDER BY created_at, id",
    )
    .bind(eventId)
    .all<AlertRow>();
  return results;
}

export async function markAlertHandled(db: D1Database, id: number, at = new Date().toISOString()) {
  await db
    .prepare("UPDATE online_alerts SET handled_at = ? WHERE id = ? AND handled_at IS NULL")
    .bind(at, id)
    .run();
}

export const getOnlineOrder = (db: D1Database, orderId: number) =>
  db
    .prepare("SELECT * FROM online_orders WHERE order_id = ?")
    .bind(orderId)
    .first<OnlineOrderRow>();
