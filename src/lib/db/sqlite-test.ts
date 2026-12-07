import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { D1Database, D1PreparedStatement } from "./d1";

const MIGRATIONS_DIR = join(process.cwd(), "migrations");
const migrationFiles = () =>
  readdirSync(MIGRATIONS_DIR)
    .filter((x) => x.endsWith(".sql"))
    .sort();

/** Applica una migrazione in una transazione, come D1 (così vale PRAGMA defer_foreign_keys). */
export function applyMigration(raw: DatabaseSync, file: string) {
  raw.exec("BEGIN");
  try {
    raw.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
    raw.exec("COMMIT");
  } catch (e) {
    raw.exec("ROLLBACK");
    throw e;
  }
}

/**
 * D1 finto per i test: SQLite in memoria con le migrazioni vere del progetto.
 * before: si ferma prima della migrazione indicata (per provarla su dati già presenti).
 */
export function createTestDb(opts: { before?: string } = {}): D1Database & {
  raw: DatabaseSync;
  /** Applica le migrazioni rimaste (dopo before) */
  migrateRest: () => void;
} {
  const raw = new DatabaseSync(":memory:");
  const files = migrationFiles();
  const stop = opts.before ? files.findIndex((f) => f.startsWith(opts.before!)) : files.length;
  if (stop < 0) throw new Error(`Migrazione ${opts.before} non trovata`);
  for (const f of files.slice(0, stop)) applyMigration(raw, f);
  const migrateRest = () => {
    for (const f of files.slice(stop)) applyMigration(raw, f);
  };
  const prepare = (query: string, values: unknown[] = []): D1PreparedStatement => ({
    bind: (...v: unknown[]) => prepare(query, v),
    first: async <T>() => (raw.prepare(query).get(...(values as never[])) as T) ?? null,
    all: async <T>() => ({
      results: raw.prepare(query).all(...(values as never[])) as T[],
      success: true,
    }),
    run: async () => {
      raw.prepare(query).run(...(values as never[]));
      return { results: [], success: true };
    },
  });
  return {
    raw,
    migrateRest,
    prepare: (q) => prepare(q),
    batch: async (stmts) => {
      raw.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        raw.exec("COMMIT");
        return out;
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
