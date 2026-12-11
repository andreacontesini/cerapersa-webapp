import type { D1Database } from "./db/d1";
import { MAX_PIECES, type PlanRow } from "./production-plan";

/** Piano di produzione condiviso (Step 43): uno solo, per Andrea e Gilda. */
const now = () => new Date().toISOString();

export async function getPlan(db: D1Database): Promise<PlanRow[]> {
  const r = await db
    .prepare("SELECT id, product_id, fragrance_id, qty FROM production_plan ORDER BY id")
    .all<PlanRow>();
  return r.results;
}

/** Aggiunge i pezzi; se la combinazione c'è già li somma (anche senza fragranza: NULL ≠ NULL nell'UNIQUE). */
export async function addToPlan(
  db: D1Database,
  productId: number,
  fragranceId: number | null,
  qty: number,
  by: number | null,
) {
  const at = now();
  const existing = await db
    .prepare("SELECT id FROM production_plan WHERE product_id = ? AND fragrance_id IS ?")
    .bind(productId, fragranceId)
    .first<{ id: number }>();
  if (existing) {
    await db
      .prepare(
        `UPDATE production_plan SET qty = MIN(qty + ?, ?), updated_at = ?, updated_by = ? WHERE id = ?`,
      )
      .bind(qty, MAX_PIECES, at, by, existing.id)
      .run();
    return;
  }
  await db
    .prepare(
      `INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(productId, fragranceId, Math.min(qty, MAX_PIECES), at, by, at, by)
    .run();
}

export async function setPlanQty(db: D1Database, id: number, qty: number, by: number | null) {
  const exists = await db
    .prepare("SELECT 1 AS x FROM production_plan WHERE id = ?")
    .bind(id)
    .first();
  if (!exists) return false;
  await db
    .prepare("UPDATE production_plan SET qty = ?, updated_at = ?, updated_by = ? WHERE id = ?")
    .bind(qty, now(), by, id)
    .run();
  return true;
}

export async function removePlanRow(db: D1Database, id: number) {
  await db.prepare("DELETE FROM production_plan WHERE id = ?").bind(id).run();
}

export async function clearPlan(db: D1Database) {
  await db.prepare("DELETE FROM production_plan").run();
}
