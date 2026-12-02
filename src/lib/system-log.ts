import type { D1Database } from "./db/d1";

/**
 * Registro di sistema (pagina Registro): ordini online, webhook, Brevo, controlli periodici ed
 * errori del server. Ogni voce va anche nei log di Cloudflare come prima. Scrivere nel registro
 * non fa mai fallire l'operazione che lo chiama.
 */

export type LogLevel = "info" | "warn" | "error";
export type LogSource = "ordini" | "webhook" | "brevo" | "controlli" | "cassa" | "server";

export interface LogEntry {
  level: LogLevel;
  source: LogSource;
  message: string;
  detail?: unknown;
}

export interface LogRow {
  id: number;
  at: string;
  level: LogLevel;
  source: LogSource;
  message: string;
  detail: string | null;
}

/** Voci tenute: 60 giorni (pulizia dai controlli periodici). */
export const LOG_RETENTION_DAYS = 60;

function detailText(detail: unknown): string | null {
  if (detail === undefined || detail === null || detail === "") return null;
  if (detail instanceof Error) return detail.stack ?? `${detail.name}: ${detail.message}`;
  if (typeof detail === "string") return detail;
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}

export async function systemLog(db: D1Database, entry: LogEntry, now = new Date()) {
  const detail = detailText(entry.detail);
  const line = `[${entry.source}] ${entry.message}`;
  if (entry.level === "error") console.error(line, entry.detail ?? "");
  else if (entry.level === "warn") console.warn(line, entry.detail ?? "");
  else console.log(line);
  try {
    await db
      .prepare("INSERT INTO system_log (at, level, source, message, detail) VALUES (?, ?, ?, ?, ?)")
      .bind(
        now.toISOString(),
        entry.level,
        entry.source,
        entry.message,
        detail?.slice(0, 4000) ?? null,
      )
      .run();
  } catch (e) {
    console.error("Registro di sistema non scritto", e);
  }
}

export interface LogQuery {
  /** "warn" = avvisi ed errori, "error" = solo errori */
  minLevel?: "warn" | "error";
  source?: LogSource;
  /** Voci più vecchie di questo id (pagina successiva) */
  beforeId?: number;
  limit?: number;
}

export async function listSystemLog(db: D1Database, q: LogQuery = {}): Promise<LogRow[]> {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.minLevel === "error") where.push("level = 'error'");
  if (q.minLevel === "warn") where.push("level IN ('warn', 'error')");
  if (q.source) {
    where.push("source = ?");
    args.push(q.source);
  }
  if (q.beforeId) {
    where.push("id < ?");
    args.push(q.beforeId);
  }
  const { results } = await db
    .prepare(
      `SELECT * FROM system_log ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY id DESC LIMIT ?`,
    )
    .bind(...args, Math.min(q.limit ?? 100, 500))
    .all<LogRow>();
  return results;
}

/** Errori nelle ultime ore (per il pallino rosso accanto alla voce Registro). */
export async function recentErrorCount(db: D1Database, hours = 24, nowMs = Date.now()) {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM system_log WHERE level = 'error' AND at >= ?")
    .bind(new Date(nowMs - hours * 3_600_000).toISOString())
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function pruneSystemLog(db: D1Database, nowMs = Date.now()) {
  await db
    .prepare("DELETE FROM system_log WHERE at < ?")
    .bind(new Date(nowMs - LOG_RETENTION_DAYS * 86_400_000).toISOString())
    .run();
}
