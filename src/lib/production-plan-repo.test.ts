import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import { addToPlan, clearPlan, getPlan, removePlanRow, setPlanQty } from "./production-plan-repo";

function seeded() {
  const db = createTestDb();
  db.raw.exec(
    `INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('Candela', 1, 'x'), ('Palo', 1, 'x');
     INSERT INTO fragrances (name, updated_at) VALUES ('Lavanda', 'x');`,
  );
  return db;
}
const rows = async (db: ReturnType<typeof createTestDb>) =>
  (await getPlan(db)).map((r) => [r.product_id, r.fragrance_id, r.qty]);

describe("piano di produzione su D1", () => {
  it("Aggiungi somma sulla stessa combinazione, anche senza fragranza", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 6, 1);
    await addToPlan(db, 1, 1, 4, 1);
    await addToPlan(db, 2, null, 2, 1);
    await addToPlan(db, 2, null, 3, 1);
    expect(await rows(db)).toEqual([
      [1, 1, 10],
      [2, null, 5],
    ]);
  });

  it("la somma non supera 9999", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 9000, 1);
    await addToPlan(db, 1, 1, 9000, 1);
    expect(await rows(db)).toEqual([[1, 1, 9999]]);
  });

  it("cambia pezzi, togli, svuota", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 6, 1);
    await addToPlan(db, 2, null, 2, 1);
    const [a, b] = await getPlan(db);
    expect(await setPlanQty(db, a.id, 3, 1)).toBe(true);
    expect(await setPlanQty(db, 999, 3, 1)).toBe(false);
    await removePlanRow(db, b.id);
    expect(await rows(db)).toEqual([[1, 1, 3]]);
    await clearPlan(db);
    expect(await getPlan(db)).toEqual([]);
  });

  it("fragranza eliminata: la riga resta senza fragranza", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 6, 1);
    db.raw.exec("DELETE FROM fragrances WHERE id = 1");
    expect(await rows(db)).toEqual([[1, null, 6]]);
  });
});
