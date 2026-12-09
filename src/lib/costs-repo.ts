import type { D1Database } from "./db/d1";
import type {
  CostItem,
  CostItemInput,
  CostProduct,
  CostProductHead,
  CostProductInput,
  CostSettings,
  FormulaInput,
  FormulaLine,
  RecipeLine,
} from "./costs";

export interface CostData {
  items: CostItem[];
  products: CostProduct[];
  recipe: RecipeLine[];
  settings: CostSettings;
}

const DEFAULT_SETTINGS: CostSettings = {
  regime: "privato",
  coefficient_pct: 67,
  tax_pct: 15,
  contributions_pct: 0,
  target_margin_pct: 70,
  promo_margin_pct: 50,
};

/** Tutto quello che serve alla pagina Costi. */
export async function getCostData(db: D1Database): Promise<CostData> {
  const [items, products, recipe, settings] = await Promise.all([
    db
      .prepare(
        `SELECT i.*, u.display_name AS updated_by_name FROM cost_items i
         LEFT JOIN users u ON u.id = i.updated_by ORDER BY i.name COLLATE NOCASE`,
      )
      .all<CostItem>(),
    db.prepare("SELECT * FROM cost_products ORDER BY sort, id").all<CostProduct>(),
    db
      .prepare("SELECT product_id, item_id, category, qty FROM cost_recipe_lines ORDER BY id")
      .all<RecipeLine>(),
    db
      .prepare(
        `SELECT regime, coefficient_pct, tax_pct, contributions_pct, target_margin_pct, promo_margin_pct
         FROM cost_settings WHERE id = 1`,
      )
      .first<CostSettings>(),
  ]);
  return {
    items: items.results,
    products: products.results,
    recipe: recipe.results,
    settings: settings ?? DEFAULT_SETTINGS,
  };
}

const now = () => new Date().toISOString();

export async function addCostItem(db: D1Database, v: CostItemInput, by: number | null) {
  await db
    .prepare(
      `INSERT INTO cost_items (name, category, unit, pack_qty, pack_price_cents, supplier, url, note,
         updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      v.name,
      v.category,
      v.unit,
      v.packQty,
      v.packPriceCents,
      v.supplier,
      v.url,
      v.note,
      now(),
      by,
    )
    .run();
}

export async function updateCostItem(
  db: D1Database,
  id: number,
  v: CostItemInput,
  by: number | null,
) {
  await db
    .prepare(
      `UPDATE cost_items SET name = ?, category = ?, unit = ?, pack_qty = ?, pack_price_cents = ?, supplier = ?,
       url = ?, note = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
    )
    .bind(
      v.name,
      v.category,
      v.unit,
      v.packQty,
      v.packPriceCents,
      v.supplier,
      v.url,
      v.note,
      now(),
      by,
      id,
    )
    .run();
}

/** Elimina una voce solo se nessuna formula né produzione la usa (i movimenti se ne vanno con lei). */
export async function deleteCostItem(db: D1Database, id: number): Promise<boolean> {
  const used = await db
    .prepare(
      `SELECT 1 AS x FROM cost_recipe_lines WHERE item_id = ?
       UNION ALL SELECT 1 FROM productions WHERE fragrance_item_id = ?
       UNION ALL SELECT 1 FROM material_movements WHERE item_id = ? AND production_id IS NOT NULL
       LIMIT 1`,
    )
    .bind(id, id, id)
    .first();
  if (used) return false;
  await db.prepare("DELETE FROM cost_items WHERE id = ?").bind(id).run();
  return true;
}

const recipeInserts = (
  db: D1Database,
  productWhere: { sql: string; value: unknown },
  lines: FormulaLine[],
) =>
  lines.map((l) =>
    l.itemId !== null
      ? db
          .prepare(
            `INSERT INTO cost_recipe_lines (product_id, item_id, qty)
             SELECT p.id, i.id, ? FROM cost_products p, cost_items i
             WHERE ${productWhere.sql} AND i.id = ?`,
          )
          .bind(l.qty, productWhere.value, l.itemId)
      : db
          .prepare(
            `INSERT INTO cost_recipe_lines (product_id, category, qty)
             SELECT p.id, ?, ? FROM cost_products p WHERE ${productWhere.sql}`,
          )
          .bind(l.category, l.qty, productWhere.value),
  );

/** Nuova formula con prezzo e righe, tutto insieme; in fondo all'elenco. */
export async function createCostProduct(db: D1Database, v: CostProductInput, by: number | null) {
  // codice interno per agganciare le righe nello stesso batch
  const code = `app-${crypto.randomUUID()}`;
  await db.batch([
    db
      .prepare(
        `INSERT INTO cost_products (code, name, description, sale_price_cents, sort, updated_at, updated_by)
         VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort), -1) + 1 FROM cost_products), ?, ?)`,
      )
      .bind(code, v.name, v.description, v.salePriceCents, now(), by),
    ...recipeInserts(db, { sql: "p.code = ?", value: code }, v.lines),
  ]);
}

/** Nome, descrizione e prezzo (pagina Margini); la formula non cambia. */
export async function updateCostProductHead(
  db: D1Database,
  id: number,
  v: CostProductHead,
  by: number | null,
) {
  await db
    .prepare(
      `UPDATE cost_products SET name = ?, description = ?, sale_price_cents = ?, updated_at = ?,
       updated_by = ? WHERE id = ?`,
    )
    .bind(v.name, v.description, v.salePriceCents, now(), by, id)
    .run();
}

/** Nome, descrizione e righe della formula (pagina Produzione); il prezzo non cambia. */
export async function updateFormula(
  db: D1Database,
  id: number,
  v: FormulaInput,
  by: number | null,
) {
  await db.batch([
    db
      .prepare(
        "UPDATE cost_products SET name = ?, description = ?, updated_at = ?, updated_by = ? WHERE id = ?",
      )
      .bind(v.name, v.description, now(), by, id),
    db.prepare("DELETE FROM cost_recipe_lines WHERE product_id = ?").bind(id),
    ...recipeInserts(db, { sql: "p.id = ?", value: id }, v.lines),
  ]);
}

/** Elimina prodotto e formula, solo se nessuna produzione lo usa. */
export async function deleteCostProduct(db: D1Database, id: number): Promise<boolean> {
  const used = await db
    .prepare("SELECT 1 AS x FROM productions WHERE product_id = ? LIMIT 1")
    .bind(id)
    .first();
  if (used) return false;
  await db.batch([
    db.prepare("DELETE FROM cost_recipe_lines WHERE product_id = ?").bind(id),
    db.prepare("DELETE FROM cost_products WHERE id = ?").bind(id),
  ]);
  return true;
}

export async function updateCostSettings(db: D1Database, s: CostSettings, by: number | null) {
  await db
    .prepare(
      `UPDATE cost_settings SET regime = ?, coefficient_pct = ?, tax_pct = ?, contributions_pct = ?,
       target_margin_pct = ?, promo_margin_pct = ?, updated_at = ?, updated_by = ? WHERE id = 1`,
    )
    .bind(
      s.regime,
      s.coefficient_pct,
      s.tax_pct,
      s.contributions_pct,
      s.target_margin_pct,
      s.promo_margin_pct,
      now(),
      by,
    )
    .run();
}
