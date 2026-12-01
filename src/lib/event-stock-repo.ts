import type { CpEvent } from "./catalog";
import type { D1Database, D1PreparedStatement } from "./db/d1";

/** Evento attivo (uno solo), da D1. */
export async function getActiveEvent(db: D1Database): Promise<CpEvent | null> {
  const row = await db
    .prepare("SELECT id, name, date FROM events WHERE status = 'active' LIMIT 1")
    .first<CpEvent>();
  return row ?? null;
}

/** Pezzi al banco dell'evento: idProdotto → pezzi. Prodotto assente = non contato. */
export async function getEventStock(db: D1Database, eventId: string): Promise<Map<number, number>> {
  const { results } = await db
    .prepare("SELECT product_id, qty FROM event_stock WHERE event_id = ?")
    .bind(eventId)
    .all<{ product_id: number; qty: number }>();
  return new Map(results.map((r) => [r.product_id, r.qty]));
}

/**
 * Carico fatto: almeno un prodotto con pezzi al banco, oppure vendite già registrate
 * (a fine giornata il banco può essere vuoto, ma il carico c'era).
 */
export async function hasEventLoad(db: D1Database, eventId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS x FROM event_stock WHERE event_id = ? AND qty > 0
       UNION ALL
       SELECT 1 FROM sales WHERE event_id = ? AND status = 'completed'
       LIMIT 1`,
    )
    .bind(eventId, eventId)
    .first();
  return row !== null;
}

/**
 * Istruzioni per scrivere i pezzi al banco (valori assoluti): null = non contato (riga tolta).
 * Restituite come statement, così si possono unire ad altre scritture in un'unica transazione.
 */
export function eventStockStatements(
  db: D1Database,
  eventId: string,
  updates: { id: number; qty: number | null }[],
): D1PreparedStatement[] {
  const now = new Date().toISOString();
  return updates.map((u) =>
    u.qty === null
      ? db
          .prepare("DELETE FROM event_stock WHERE event_id = ? AND product_id = ?")
          .bind(eventId, u.id)
      : db
          .prepare(
            `INSERT INTO event_stock (event_id, product_id, qty, updated_at) VALUES (?, ?, ?, ?)
             ON CONFLICT(event_id, product_id) DO UPDATE SET qty = excluded.qty, updated_at = excluded.updated_at`,
          )
          .bind(eventId, u.id, Math.max(0, Math.trunc(u.qty)), now),
  );
}

export async function setEventStock(
  db: D1Database,
  eventId: string,
  updates: { id: number; qty: number | null }[],
) {
  const stmts = eventStockStatements(db, eventId, updates);
  if (stmts.length > 0) await db.batch(stmts);
}
