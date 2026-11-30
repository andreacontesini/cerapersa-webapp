import type { CpEvent } from "./catalog";
import type { D1Database } from "./db/d1";

export interface EventRow {
  id: string;
  name: string;
  date: string;
  location: string | null;
  status: "planned" | "active" | "closed";
  created_at: string;
  activated_at: string | null;
  closed_at: string | null;
}

export interface EventTotals {
  income: number;
  spent: number;
  salesCount: number;
}

const now = () => new Date().toISOString();

export async function listEvents(db: D1Database): Promise<EventRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM events ORDER BY date, created_at")
    .all<EventRow>();
  return results;
}

export const getEvent = (db: D1Database, id: string) =>
  db.prepare("SELECT * FROM events WHERE id = ?").bind(id).first<EventRow>();

export async function insertEvent(
  db: D1Database,
  e: {
    id: string;
    name: string;
    date: string;
    location: string | null;
    status: EventRow["status"];
  },
) {
  const t = now();
  await db
    .prepare(
      `INSERT INTO events (id, name, date, location, status, created_at, activated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(e.id, e.name, e.date, e.location, e.status, t, e.status === "active" ? t : null)
    .run();
}

export async function updateEventDetails(
  db: D1Database,
  id: string,
  e: { name: string; date: string; location: string | null },
) {
  await db
    .prepare("UPDATE events SET name = ?, date = ?, location = ? WHERE id = ?")
    .bind(e.name, e.date, e.location, id)
    .run();
}

export async function setEventStatus(db: D1Database, id: string, status: EventRow["status"]) {
  const col = status === "active" ? "activated_at" : status === "closed" ? "closed_at" : null;
  await db
    .prepare(`UPDATE events SET status = ?${col ? `, ${col} = ?` : ""} WHERE id = ?`)
    .bind(...(col ? [status, now(), id] : [status, id]))
    .run();
}

/** Solo gli eventi in programma si possono eliminare. */
export async function deletePlannedEvent(db: D1Database, id: string) {
  await db.prepare("DELETE FROM events WHERE id = ? AND status = 'planned'").bind(id).run();
}

/**
 * Allinea D1 all'evento attivo scritto nei prodotti (es. eventi creati prima di questa tabella):
 * se manca lo aggiunge, se esiste lo segna attivo con nome e data dei prodotti.
 */
export async function syncActiveEvent(db: D1Database, active: CpEvent | null) {
  if (!active) return;
  const row = await getEvent(db, active.id);
  if (!row) {
    await insertEvent(db, { ...active, location: null, status: "active" });
    return;
  }
  if (row.status !== "active" || row.name !== active.name || row.date !== active.date) {
    await db
      .prepare(
        "UPDATE events SET status = 'active', name = ?, date = ?, activated_at = COALESCE(activated_at, ?) WHERE id = ?",
      )
      .bind(active.name, active.date, now(), active.id)
      .run();
  }
}

/** Incassi (vendite non annullate), spese e numero di vendite per evento. */
export async function totalsByEvent(db: D1Database): Promise<Map<string, EventTotals>> {
  const [{ results: sales }, { results: spent }] = await Promise.all([
    db
      .prepare(
        "SELECT event_id, SUM(total_cents) AS income, COUNT(*) AS n FROM sales WHERE status = 'completed' GROUP BY event_id",
      )
      .all<{ event_id: string; income: number; n: number }>(),
    db
      .prepare("SELECT event_id, SUM(amount_cents) AS spent FROM event_expenses GROUP BY event_id")
      .all<{ event_id: string; spent: number }>(),
  ]);
  const out = new Map<string, EventTotals>();
  for (const s of sales) out.set(s.event_id, { income: s.income, spent: 0, salesCount: s.n });
  for (const e of spent) {
    const t = out.get(e.event_id) ?? { income: 0, spent: 0, salesCount: 0 };
    out.set(e.event_id, { ...t, spent: e.spent });
  }
  return out;
}

/**
 * Eventi che hanno vendite o spese ma non sono nella tabella eventi (chiusi con versioni
 * precedenti): vengono aggiunti come conclusi, con nome e data della prima vendita.
 */
export async function backfillEventsFromSales(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT s.event_id AS id, MAX(s.event_name) AS name, MIN(s.created_at) AS first_at
       FROM sales s LEFT JOIN events e ON e.id = s.event_id
       WHERE e.id IS NULL GROUP BY s.event_id`,
    )
    .all<{ id: string; name: string; first_at: string }>();
  for (const r of results) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO events (id, name, date, location, status, created_at, closed_at)
         VALUES (?, ?, ?, NULL, 'closed', ?, ?)`,
      )
      .bind(r.id, r.name, r.first_at.slice(0, 10), r.first_at, r.first_at)
      .run();
  }
  return results.length;
}

/**
 * Elimina dallo storico un evento concluso con tutte le sue statistiche (vendite, righe,
 * spese, pezzi al banco, ordini online e avvisi), in un'unica transazione.
 * Riguarda solo D1: le giacenze su WooCommerce non cambiano. Restituisce false se l'evento
 * non esiste o non è concluso.
 */
export async function deleteClosedEvent(db: D1Database, id: string): Promise<boolean> {
  const row = await getEvent(db, id);
  if (!row || row.status !== "closed") return false;
  await db.batch([
    db
      .prepare("DELETE FROM sale_lines WHERE sale_id IN (SELECT id FROM sales WHERE event_id = ?)")
      .bind(id),
    db.prepare("DELETE FROM sales WHERE event_id = ?").bind(id),
    db.prepare("DELETE FROM event_expenses WHERE event_id = ?").bind(id),
    db.prepare("DELETE FROM event_stock WHERE event_id = ?").bind(id),
    db.prepare("DELETE FROM online_alerts WHERE event_id = ?").bind(id),
    db.prepare("DELETE FROM online_orders WHERE event_id = ?").bind(id),
    db.prepare("DELETE FROM events WHERE id = ? AND status = 'closed'").bind(id),
  ]);
  return true;
}
