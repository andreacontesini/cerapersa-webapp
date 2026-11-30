import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { D1Database, D1PreparedStatement } from "./d1";

/** D1 finto per i test: SQLite in memoria con le migrazioni vere del progetto. */
export function createTestDb(): D1Database & { raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:");
  const dir = join(process.cwd(), "migrations");
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    raw.exec(readFileSync(join(dir, f), "utf8"));
  }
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
