import type { D1Database } from "./db/d1";
import type {
  CostItem,
  CostItemInput,
  CostProduct,
  CostProductInput,
  CostSettings,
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
  min_margin_pct: 60,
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
    db.prepare("SELECT product_id, item_id, qty FROM cost_recipe_lines").all<RecipeLine>(),
    db
      .prepare(
        "SELECT regime, coefficient_pct, tax_pct, contributions_pct, min_margin_pct FROM cost_settings WHERE id = 1",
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
      `INSERT INTO cost_items (name, unit, pack_qty, pack_price_cents, supplier, url, note, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(v.name, v.unit, v.packQty, v.packPriceCents, v.supplier, v.url, v.note, now(), by)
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
      `UPDATE cost_items SET name = ?, unit = ?, pack_qty = ?, pack_price_cents = ?, supplier = ?,
       url = ?, note = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
    )
    .bind(v.name, v.unit, v.packQty, v.packPriceCents, v.supplier, v.url, v.note, now(), by, id)
    .run();
}

/** Elimina una voce solo se nessuna ricetta la usa. */
export async function deleteCostItem(db: D1Database, id: number): Promise<boolean> {
  const used = await db
    .prepare("SELECT 1 AS x FROM cost_recipe_lines WHERE item_id = ? LIMIT 1")
    .bind(id)
    .first();
  if (used) return false;
  await db.prepare("DELETE FROM cost_items WHERE id = ?").bind(id).run();
  return true;
}

/** Nuovo prezzo e nuova ricetta del prodotto, tutto insieme. */
export async function updateCostProduct(
  db: D1Database,
  id: number,
  v: CostProductInput,
  by: number | null,
) {
  await db.batch([
    db
      .prepare(
        "UPDATE cost_products SET sale_price_cents = ?, updated_at = ?, updated_by = ? WHERE id = ?",
      )
      .bind(v.salePriceCents, now(), by, id),
    db.prepare("DELETE FROM cost_recipe_lines WHERE product_id = ?").bind(id),
    ...v.lines.map((l) =>
      db
        .prepare(
          `INSERT INTO cost_recipe_lines (product_id, item_id, qty)
           SELECT ?, id, ? FROM cost_items WHERE id = ?`,
        )
        .bind(id, l.qty, l.itemId),
    ),
  ]);
}

export async function updateCostSettings(db: D1Database, s: CostSettings, by: number | null) {
  await db
    .prepare(
      `UPDATE cost_settings SET regime = ?, coefficient_pct = ?, tax_pct = ?, contributions_pct = ?,
       min_margin_pct = ?, updated_at = ?, updated_by = ? WHERE id = 1`,
    )
    .bind(s.regime, s.coefficient_pct, s.tax_pct, s.contributions_pct, s.min_margin_pct, now(), by)
    .run();
}
