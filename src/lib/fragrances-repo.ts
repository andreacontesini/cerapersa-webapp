import type { D1Database } from "./db/d1";
import type { Fragrance, FragranceInput } from "./fragrances";

/** Archivio fragranze su D1 (Step 43). */
const now = () => new Date().toISOString();

const exists = async (db: D1Database, id: number) =>
  (await db.prepare("SELECT 1 AS x FROM fragrances WHERE id = ?").bind(id).first()) !== null;

export async function listFragrances(db: D1Database): Promise<Fragrance[]> {
  const r = await db
    .prepare("SELECT * FROM fragrances ORDER BY name COLLATE NOCASE")
    .all<Fragrance>();
  return r.results;
}

/** Nuova (id null) o modifica. Il nome è unico senza badare alle maiuscole. */
export async function saveFragrance(
  db: D1Database,
  id: number | null,
  v: FragranceInput,
  by: number | null,
): Promise<"ok" | "duplicate" | "missing"> {
  if (id !== null && !(await exists(db, id))) return "missing";
  const dup = await db
    .prepare("SELECT 1 AS x FROM fragrances WHERE name = ? COLLATE NOCASE AND id IS NOT ?")
    .bind(v.name, id)
    .first();
  if (dup) return "duplicate";
  if (id === null) {
    await db
      .prepare(
        `INSERT INTO fragrances (name, original_name, supplier, url, uses, note, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(v.name, v.originalName, v.supplier, v.url, v.uses, v.note, now(), by)
      .run();
    return "ok";
  }
  await db
    .prepare(
      `UPDATE fragrances SET name = ?, original_name = ?, supplier = ?, url = ?, uses = ?, note = ?,
         updated_at = ?, updated_by = ? WHERE id = ?`,
    )
    .bind(v.name, v.originalName, v.supplier, v.url, v.uses, v.note, now(), by, id)
    .run();
  return "ok";
}

export async function setFragranceStock(
  db: D1Database,
  id: number,
  grams: number,
  by: number | null,
): Promise<boolean> {
  if (!(await exists(db, id))) return false;
  await db
    .prepare("UPDATE fragrances SET stock_g = ?, updated_at = ?, updated_by = ? WHERE id = ?")
    .bind(Math.round(grams * 1000) / 1000, now(), by, id)
    .run();
  return true;
}

/** Le righe del piano che la usavano restano, senza fragranza (ON DELETE SET NULL). */
export async function deleteFragrance(db: D1Database, id: number): Promise<boolean> {
  if (!(await exists(db, id))) return false;
  await db.prepare("DELETE FROM fragrances WHERE id = ?").bind(id).run();
  return true;
}
