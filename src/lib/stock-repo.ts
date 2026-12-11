import type { D1Database } from "./db/d1";
import {
  formatAmount,
  MAX_PIECES,
  piecesLabel,
  kindUse,
  type FormulaInput,
  type FormulaLine,
  type PlanRow,
  type ProductionKind,
  type StockItem,
  type StockItemInput,
} from "./stock";
import { needsFor, shortages, type StockData } from "./stock-production";

/** Magazzino, formule e produzione unica su D1 (Step 44). */

const now = () => new Date().toISOString();
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export async function getStockData(db: D1Database): Promise<StockData> {
  const [items, formula, plan] = await Promise.all([
    db.prepare("SELECT * FROM stock_items ORDER BY name COLLATE NOCASE").all<StockItem>(),
    db
      .prepare("SELECT id, kind, item_id, qty FROM stock_formula_lines ORDER BY id")
      .all<FormulaLine>(),
    db.prepare("SELECT id, kind, fragrance_id, qty FROM stock_plan ORDER BY id").all<PlanRow>(),
  ]);
  return { items: items.results, formula: formula.results, plan: plan.results };
}

const stockOf = (db: D1Database, id: number) =>
  db
    .prepare("SELECT stock_qty, category FROM stock_items WHERE id = ?")
    .bind(id)
    .first<{ stock_qty: number; category: string }>();

/** Nuovo elemento (giacenza 0) o modifica; fra fragranze e altre categorie non si passa. */
export async function saveStockItem(
  db: D1Database,
  id: number | null,
  v: StockItemInput,
  by: number | null,
): Promise<"ok" | "duplicate" | "missing" | "category"> {
  if (id !== null) {
    const cur = await stockOf(db, id);
    if (!cur) return "missing";
    if ((cur.category === "fragranze") !== (v.category === "fragranze")) return "category";
  }
  const dup = await db
    .prepare("SELECT 1 AS x FROM stock_items WHERE name = ? COLLATE NOCASE AND id IS NOT ?")
    .bind(v.name, id)
    .first();
  if (dup) return "duplicate";
  const values = [
    v.name,
    v.category,
    v.unit,
    v.uses,
    v.originalName,
    v.supplier,
    v.url,
    v.note,
    now(),
    by,
  ];
  if (id === null) {
    await db
      .prepare(
        `INSERT INTO stock_items (name, category, unit, uses, original_name, supplier, url, note,
           updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...values)
      .run();
  } else {
    await db
      .prepare(
        `UPDATE stock_items SET name = ?, category = ?, unit = ?, uses = ?, original_name = ?,
           supplier = ?, url = ?, note = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
      )
      .bind(...values, id)
      .run();
  }
  return "ok";
}

/** Elimina solo se nessuna formula né la produzione lo usano (i movimenti se ne vanno con lui). */
export async function deleteStockItem(
  db: D1Database,
  id: number,
): Promise<"ok" | "used" | "missing"> {
  if (!(await stockOf(db, id))) return "missing";
  const used = await db
    .prepare(
      `SELECT 1 AS x FROM stock_formula_lines WHERE item_id = ?
       UNION ALL SELECT 1 FROM stock_plan WHERE fragrance_id = ? LIMIT 1`,
    )
    .bind(id, id)
    .first();
  if (used) return "used";
  await db.prepare("DELETE FROM stock_items WHERE id = ?").bind(id).run();
  return "ok";
}

const movement = (
  db: D1Database,
  id: number,
  kind: "arrivo" | "correzione",
  delta: number,
  at: string,
  by: number | null,
) =>
  db
    .prepare(
      `INSERT INTO stock_movements (item_id, kind, delta, stock_after, note, created_at, created_by)
       SELECT id, ?, ?, stock_qty, NULL, ?, ? FROM stock_items WHERE id = ?`,
    )
    .bind(kind, delta, at, by, id);

/** Merce arrivata: aggiunge alla giacenza. */
export async function receiveStock(db: D1Database, id: number, qty: number, by: number | null) {
  if (!(await stockOf(db, id))) return false;
  const at = now();
  await db.batch([
    db
      .prepare(
        "UPDATE stock_items SET stock_qty = round(stock_qty + ?, 3), updated_at = ?, updated_by = ? WHERE id = ?",
      )
      .bind(qty, at, by, id),
    movement(db, id, "arrivo", qty, at, by),
  ]);
  return true;
}

/** Giacenza vera scritta a mano: registra la differenza. */
export async function correctStock(db: D1Database, id: number, qty: number, by: number | null) {
  const cur = await stockOf(db, id);
  if (!cur) return false;
  const at = now();
  await db.batch([
    db
      .prepare("UPDATE stock_items SET stock_qty = ?, updated_at = ?, updated_by = ? WHERE id = ?")
      .bind(round3(qty), at, by, id),
    movement(db, id, "correzione", round3(qty - cur.stock_qty), at, by),
  ]);
  return true;
}

/** Sostituisce la formula del tipo: posto fragranza + righe su voci adatte (non fragranze). */
export async function saveFormula(db: D1Database, kind: ProductionKind, v: FormulaInput) {
  await db.batch([
    db.prepare("DELETE FROM stock_formula_lines WHERE kind = ?").bind(kind),
    db
      .prepare("INSERT INTO stock_formula_lines (kind, item_id, qty) VALUES (?, NULL, ?)")
      .bind(kind, v.fragranceQty),
    ...v.lines.map((l) =>
      db
        .prepare(
          `INSERT INTO stock_formula_lines (kind, item_id, qty)
           SELECT ?, id, ? FROM stock_items
           WHERE id = ? AND category <> 'fragranze' AND uses IN ('entrambi', ?)`,
        )
        .bind(kind, l.qty, l.itemId, kindUse(kind)),
    ),
  ]);
}

/** Aggiunge pezzi; se tipo e fragranza ci sono già li somma (al massimo 9999). */
export async function addToPlan(
  db: D1Database,
  kind: ProductionKind,
  fragranceId: number,
  qty: number,
  by: number | null,
) {
  const at = now();
  await db
    .prepare(
      `INSERT INTO stock_plan (kind, fragrance_id, qty, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (kind, fragrance_id) DO UPDATE SET qty = MIN(qty + excluded.qty, ?),
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    )
    .bind(kind, fragranceId, Math.min(qty, MAX_PIECES), at, by, at, by, MAX_PIECES)
    .run();
}

export async function setPlanQty(db: D1Database, id: number, qty: number, by: number | null) {
  const row = await db.prepare("SELECT 1 AS x FROM stock_plan WHERE id = ?").bind(id).first();
  if (!row) return false;
  await db
    .prepare("UPDATE stock_plan SET qty = ?, updated_at = ?, updated_by = ? WHERE id = ?")
    .bind(qty, now(), by, id)
    .run();
  return true;
}

export async function removePlanRow(db: D1Database, id: number) {
  await db.prepare("DELETE FROM stock_plan WHERE id = ?").bind(id).run();
}

export async function clearPlan(db: D1Database) {
  await db.prepare("DELETE FROM stock_plan").run();
}

/**
 * Riga prodotta: se tutto basta scala il magazzino (quantità esatte), registra i movimenti e toglie
 * la riga in un solo batch; altrimenti non tocca nulla. Ogni scrittura è condizionata all'esistenza
 * della riga: con due richieste ravvicinate il magazzino scala una volta sola.
 */
export async function markProduced(
  db: D1Database,
  id: number,
  by: number | null,
): Promise<{ ok: true; label: string } | { ok: false; error: string }> {
  const d = await getStockData(db);
  const row = d.plan.find((r) => r.id === id);
  if (!row)
    return { ok: false, error: "Riga non trovata: forse è già stata segnata come prodotta." };
  const needs = needsFor(row.kind, row.fragrance_id, row.qty, d);
  if (!needs.ok) return needs;
  const short = shortages(needs.value);
  if (short.length > 0) {
    const list = short
      .map(
        (n) =>
          `${n.item.name}: servono ${formatAmount(n.need, n.item.unit)}, ne hai ${formatAmount(n.stock, n.item.unit)}`,
      )
      .join("; ");
    return { ok: false, error: `Non basta: ${list}.` };
  }
  const label = `${piecesLabel(row.kind, row.qty)} ${needs.value[0].item.name}`;
  const at = now();
  const guard = "EXISTS (SELECT 1 FROM stock_plan WHERE id = ?)";
  await db.batch([
    ...needs.value.flatMap((n) => [
      db
        .prepare(
          `UPDATE stock_items SET stock_qty = MAX(0, round(stock_qty - ?, 3)), updated_at = ?,
             updated_by = ? WHERE id = ? AND ${guard}`,
        )
        .bind(n.raw, at, by, n.item.id, id),
      db
        .prepare(
          `INSERT INTO stock_movements (item_id, kind, delta, stock_after, note, created_at, created_by)
           SELECT id, 'produzione', ?, stock_qty, ?, ?, ? FROM stock_items WHERE id = ? AND ${guard}`,
        )
        .bind(-round3(n.raw), label, at, by, n.item.id, id),
    ]),
    db.prepare("DELETE FROM stock_plan WHERE id = ?").bind(id),
  ]);
  return { ok: true, label };
}
