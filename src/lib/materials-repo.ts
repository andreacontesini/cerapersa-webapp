import type { CostItemInput, CostUnit } from "./costs";
import { getCostData, type CostData } from "./costs-repo";
import type { D1Database } from "./db/d1";
import { round3, totalFor, type Need, type PlanLine } from "./materials";

/**
 * Giacenze delle materie prime e produzioni su D1 (Step 42). Ogni variazione di giacenza scrive
 * un movimento nello stesso batch (transazione) che aggiorna stock_qty.
 */

export type MovementReason =
  "arrivo" | "correzione" | "uso_altro" | "produzione" | "annullo_produzione";

export interface MovementRow {
  id: number;
  item_id: number;
  item_name: string;
  unit: CostUnit;
  delta: number;
  reason: MovementReason;
  production_id: number | null;
  note: string | null;
  created_at: string;
  created_by_name: string | null;
}

export interface ProductionRow {
  id: number;
  product_id: number;
  product_name: string;
  fragrance_item_id: number | null;
  fragrance_name: string | null;
  qty: number;
  created_at: string;
  created_by_name: string | null;
  cancelled_at: string | null;
}

export interface ProductionData extends CostData {
  productions: ProductionRow[];
  movements: MovementRow[];
}

const now = () => new Date().toISOString();

/** Tutto quello che serve alla pagina Produzione: ultime 10 produzioni e ultimi 100 movimenti. */
export async function getProductionData(db: D1Database): Promise<ProductionData> {
  const [cost, productions, movements] = await Promise.all([
    getCostData(db),
    db
      .prepare(
        `SELECT p.id, p.product_id, c.name AS product_name, p.fragrance_item_id,
           f.name AS fragrance_name, p.qty, p.created_at, u.display_name AS created_by_name,
           p.cancelled_at
         FROM productions p JOIN cost_products c ON c.id = p.product_id
         LEFT JOIN cost_items f ON f.id = p.fragrance_item_id
         LEFT JOIN users u ON u.id = p.created_by
         ORDER BY p.id DESC LIMIT 10`,
      )
      .all<ProductionRow>(),
    db
      .prepare(
        `SELECT m.id, m.item_id, i.name AS item_name, i.unit, m.delta, m.reason, m.production_id,
           m.note, m.created_at, u.display_name AS created_by_name
         FROM material_movements m JOIN cost_items i ON i.id = m.item_id
         LEFT JOIN users u ON u.id = m.created_by
         ORDER BY m.id DESC LIMIT 100`,
      )
      .all<MovementRow>(),
  ]);
  return { ...cost, productions: productions.results, movements: movements.results };
}

/** Nuova materia prima, con la giacenza iniziale come primo movimento (se diversa da zero). */
export async function addMaterial(
  db: D1Database,
  v: CostItemInput,
  initialStock: number,
  by: number | null,
) {
  // codice interno per agganciare il movimento nello stesso batch
  const code = `app-${crypto.randomUUID()}`;
  const at = now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, supplier,
           url, note, stock_qty, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        code,
        v.name,
        v.category,
        v.unit,
        v.packQty,
        v.packPriceCents,
        v.supplier,
        v.url,
        v.note,
        round3(initialStock),
        at,
        by,
      ),
    db
      .prepare(
        `INSERT INTO material_movements (item_id, delta, reason, note, created_at, created_by)
         SELECT id, stock_qty, 'correzione', 'Giacenza iniziale', ?, ? FROM cost_items
         WHERE code = ? AND stock_qty <> 0`,
      )
      .bind(at, by, code),
  ]);
}

const exists = async (db: D1Database, id: number) =>
  (await db.prepare("SELECT 1 AS x FROM cost_items WHERE id = ?").bind(id).first()) !== null;

/** Aggiunge (o toglie, con delta negativo) alla giacenza e scrive il movimento. */
async function addToStock(
  db: D1Database,
  itemId: number,
  delta: number,
  reason: "arrivo" | "uso_altro",
  note: string | null,
  by: number | null,
): Promise<boolean> {
  if (!(await exists(db, itemId))) return false;
  const d = round3(delta);
  await db.batch([
    db
      .prepare(
        `INSERT INTO material_movements (item_id, delta, reason, note, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(itemId, d, reason, note, now(), by),
    db
      .prepare("UPDATE cost_items SET stock_qty = round(stock_qty + ?, 3) WHERE id = ?")
      .bind(d, itemId),
  ]);
  return true;
}

/** Merce arrivata: giacenza + delta. */
export const recordArrival = (
  db: D1Database,
  itemId: number,
  delta: number,
  note: string | null,
  by: number | null,
) => addToStock(db, itemId, delta, "arrivo", note, by);

/** Materia prima usata per altro: giacenza − amount (può andare sotto zero). */
export const recordUse = (
  db: D1Database,
  itemId: number,
  amount: number,
  note: string | null,
  by: number | null,
) => addToStock(db, itemId, -amount, "uso_altro", note, by);

/** Giacenza contata: il movimento è la differenza (nessun movimento se coincide). */
export async function recordCount(
  db: D1Database,
  itemId: number,
  counted: number,
  note: string | null,
  by: number | null,
): Promise<boolean> {
  if (!(await exists(db, itemId))) return false;
  const c = round3(counted);
  await db.batch([
    db
      .prepare(
        `INSERT INTO material_movements (item_id, delta, reason, note, created_at, created_by)
         SELECT id, round(? - stock_qty, 3), 'correzione', ?, ?, ? FROM cost_items
         WHERE id = ? AND round(? - stock_qty, 3) <> 0`,
      )
      .bind(c, note, now(), by, itemId, c),
    db.prepare("UPDATE cost_items SET stock_qty = ? WHERE id = ?").bind(c, itemId),
  ]);
  return true;
}

/** Produzione: una riga in productions e un movimento per voce, tutto insieme. */
export async function recordProduction(
  db: D1Database,
  line: PlanLine,
  needs: Need[],
  by: number | null,
) {
  const at = now();
  // nello stesso batch (transazione) l'ultima produzione è quella appena inserita
  const lastId = "(SELECT MAX(id) FROM productions)";
  await db.batch([
    db
      .prepare(
        `INSERT INTO productions (product_id, fragrance_item_id, qty, created_at, created_by)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(line.productId, line.fragranceId, line.qty, at, by),
    ...needs.flatMap((n) => {
      const used = totalFor(n.perPiece, line.qty);
      return [
        db
          .prepare(
            `INSERT INTO material_movements (item_id, delta, reason, production_id, created_at,
               created_by)
             VALUES (?, ?, 'produzione', ${lastId}, ?, ?)`,
          )
          .bind(n.item.id, -used, at, by),
        db
          .prepare("UPDATE cost_items SET stock_qty = round(stock_qty - ?, 3) WHERE id = ?")
          .bind(used, n.item.id),
      ];
    }),
  ]);
}

/**
 * Annulla una produzione: le materie prime tornano. Ogni scrittura controlla che il ritorno di
 * quella voce non ci sia già, così un doppio clic non le restituisce due volte.
 */
export async function cancelProduction(
  db: D1Database,
  id: number,
  by: number | null,
): Promise<"ok" | "missing" | "already"> {
  const row = await db
    .prepare("SELECT cancelled_at FROM productions WHERE id = ?")
    .bind(id)
    .first<{ cancelled_at: string | null }>();
  if (!row) return "missing";
  if (row.cancelled_at) return "already";
  const moves = await db
    .prepare(
      "SELECT item_id, delta FROM material_movements WHERE production_id = ? AND reason = 'produzione'",
    )
    .bind(id)
    .all<{ item_id: number; delta: number }>();
  const at = now();
  const notReturned = `NOT EXISTS (SELECT 1 FROM material_movements
    WHERE production_id = ? AND item_id = ? AND reason = 'annullo_produzione')`;
  await db.batch([
    ...moves.results.flatMap((m) => [
      db
        .prepare(
          `UPDATE cost_items SET stock_qty = round(stock_qty - ?, 3)
           WHERE id = ? AND ${notReturned}`,
        )
        .bind(m.delta, m.item_id, id, m.item_id),
      db
        .prepare(
          `INSERT INTO material_movements (item_id, delta, reason, production_id, created_at,
             created_by)
           SELECT ?, ?, 'annullo_produzione', ?, ?, ? WHERE ${notReturned}`,
        )
        .bind(m.item_id, -m.delta, id, at, by, id, m.item_id),
    ]),
    db
      .prepare(
        "UPDATE productions SET cancelled_at = ?, cancelled_by = ? WHERE id = ? AND cancelled_at IS NULL",
      )
      .bind(at, by, id),
  ]);
  return "ok";
}
