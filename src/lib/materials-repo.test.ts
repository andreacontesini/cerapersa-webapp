import { describe, expect, it } from "vitest";
import { getCostData } from "./costs-repo";
import { createTestDb } from "./db/sqlite-test";
import { formulaNeeds } from "./materials";
import {
  addMaterial,
  cancelProduction,
  getProductionData,
  recordArrival,
  recordCount,
  recordProduction,
  recordUse,
} from "./materials-repo";

// Valori di esempio, non dati veri
const base = {
  unit: "g" as const,
  packQty: 500,
  packPriceCents: 1000,
  supplier: null,
  url: null,
  note: null,
};

async function seeded() {
  const db = createTestDb();
  await addMaterial(db, { ...base, name: "Cera", category: "altro" }, 1000, null);
  await addMaterial(db, { ...base, name: "Lavanda", category: "fragranza", packQty: 100 }, 0, null);
  db.raw.exec(
    `INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('Candela', 2000, 'x');
     INSERT INTO cost_recipe_lines (product_id, item_id, qty) VALUES (1, 1, 180);
     INSERT INTO cost_recipe_lines (product_id, category, qty) VALUES (1, 'fragranza', 8.35);`,
  );
  return db;
}

const stock = async (db: ReturnType<typeof createTestDb>) =>
  Object.fromEntries((await getCostData(db)).items.map((i) => [i.name, i.stock_qty]));

const itemId = async (db: ReturnType<typeof createTestDb>, name: string) =>
  (await getCostData(db)).items.find((i) => i.name === name)!.id;

describe("produzione su D1", () => {
  it("giacenza iniziale come correzione, poi arrivo, conteggio e uso per altro", async () => {
    const db = await seeded();
    expect(await stock(db)).toEqual({ Cera: 1000, Lavanda: 0 });
    const lavanda = await itemId(db, "Lavanda");
    expect(await recordArrival(db, lavanda, 250, "DDT 1", null)).toBe(true);
    expect(await recordCount(db, lavanda, 240.5, null, null)).toBe(true);
    expect(await recordUse(db, await itemId(db, "Cera"), 200, "Regalo", null)).toBe(true);
    expect(await recordArrival(db, 999, 1, null, null)).toBe(false);
    expect(await recordUse(db, 999, 1, null, null)).toBe(false);
    expect(await stock(db)).toEqual({ Cera: 800, Lavanda: 240.5 });
    const { movements } = await getProductionData(db);
    expect(movements.map((m) => [m.item_name, m.reason, m.delta, m.note])).toEqual([
      ["Cera", "uso_altro", -200, "Regalo"],
      ["Lavanda", "correzione", -9.5, null],
      ["Lavanda", "arrivo", 250, "DDT 1"],
      ["Cera", "correzione", 1000, "Giacenza iniziale"],
    ]);
  });

  it("conteggio uguale alla giacenza: nessun movimento", async () => {
    const db = await seeded();
    await recordCount(db, await itemId(db, "Cera"), 1000, null, null);
    expect((await getProductionData(db)).movements).toHaveLength(1);
  });

  it("produzione scala per eccesso, annullamento una sola volta", async () => {
    const db = await seeded();
    const lavanda = await itemId(db, "Lavanda");
    await recordArrival(db, lavanda, 100, null, null);
    const data = await getCostData(db);
    const r = formulaNeeds(1, data.recipe, data.items, lavanda);
    if (!r.ok) throw new Error(r.error);
    await recordProduction(db, { productId: 1, fragranceId: lavanda, qty: 3 }, r.value, null);
    // cera 3 × 180 = 540; lavanda 3 × 8,35 = 25,05 → 26
    expect(await stock(db)).toEqual({ Cera: 460, Lavanda: 74 });
    const { productions } = await getProductionData(db);
    expect(productions).toMatchObject([
      { product_name: "Candela", fragrance_name: "Lavanda", qty: 3, cancelled_at: null },
    ]);

    expect(await cancelProduction(db, productions[0].id, null)).toBe("ok");
    expect(await cancelProduction(db, productions[0].id, null)).toBe("already");
    expect(await cancelProduction(db, 999, null)).toBe("missing");
    expect(await stock(db)).toEqual({ Cera: 1000, Lavanda: 100 });
    expect((await getProductionData(db)).productions[0].cancelled_at).not.toBeNull();
  });

  it("annullamenti contemporanei: le giacenze tornano una volta sola", async () => {
    const db = await seeded();
    const data = await getCostData(db);
    const lavanda = await itemId(db, "Lavanda");
    const r = formulaNeeds(1, data.recipe, data.items, lavanda);
    if (!r.ok) throw new Error(r.error);
    await recordProduction(db, { productId: 1, fragranceId: lavanda, qty: 1 }, r.value, null);
    const id = (await getProductionData(db)).productions[0].id;
    await cancelProduction(db, id, null);
    // secondo clic che aveva letto "non annullata" prima che il primo scrivesse
    db.raw.exec(`UPDATE productions SET cancelled_at = NULL WHERE id = ${id}`);
    expect(await cancelProduction(db, id, null)).toBe("ok");
    expect(await stock(db)).toEqual({ Cera: 1000, Lavanda: 0 });
  });

  it("produzione forzata: la giacenza può andare sotto zero", async () => {
    const db = await seeded();
    const data = await getCostData(db);
    const lavanda = await itemId(db, "Lavanda");
    const r = formulaNeeds(1, data.recipe, data.items, lavanda);
    if (!r.ok) throw new Error(r.error);
    await recordProduction(db, { productId: 1, fragranceId: lavanda, qty: 1 }, r.value, null);
    expect((await stock(db)).Lavanda).toBe(-9);
  });
});
