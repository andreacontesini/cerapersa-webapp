import type { D1Database, D1PreparedStatement } from "./db/d1";

/** Valori semplici su D1 (tabella sync_state) per i controlli periodici. */

export async function getStates(db: D1Database, keys: string[]): Promise<Map<string, string>> {
  if (keys.length === 0) return new Map();
  const { results } = await db
    .prepare(`SELECT key, value FROM sync_state WHERE key IN (${keys.map(() => "?").join(", ")})`)
    .bind(...keys)
    .all<{ key: string; value: string }>();
  return new Map(results.map((r) => [r.key, r.value]));
}

export const getState = async (db: D1Database, key: string) =>
  (await getStates(db, [key])).get(key) ?? null;

export const setStateStatement = (
  db: D1Database,
  key: string,
  value: string,
): D1PreparedStatement =>
  db
    .prepare(
      `INSERT INTO sync_state (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(key, value, new Date().toISOString());

export async function setState(db: D1Database, key: string, value: string) {
  await setStateStatement(db, key, value).run();
}

/**
 * Turno per un controllo periodico: true solo per il primo che lo chiede dopo `intervalMs`.
 * Un'unica istruzione atomica, quindi due richieste contemporanee non lo prendono entrambe.
 */
export async function claimTurn(
  db: D1Database,
  key: string,
  intervalMs: number,
  nowMs = Date.now(),
): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO sync_state (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
       WHERE CAST(sync_state.value AS INTEGER) <= ?
       RETURNING key`,
    )
    .bind(key, String(nowMs), new Date(nowMs).toISOString(), nowMs - intervalMs)
    .first<{ key: string }>();
  return row !== null;
}
