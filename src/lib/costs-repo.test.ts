import { describe, expect, it } from "vitest";
import {
  addCostItem,
  createCostProduct,
  deleteCostItem,
  deleteCostProduct,
  getCostData,
  updateCostItem,
  updateCostProductHead,
  updateCostSettings,
  updateFormula,
} from "./costs-repo";
import { createTestDb } from "./db/sqlite-test";

const wood = {
  name: "Legno",
  category: "altro" as const,
  unit: "stick" as const,
  packQty: 100,
  packPriceCents: 3000,
  supplier: "Fornitore",
  url: null,
  note: null,
};

const head = { name: "Pacchetto", description: null };
const onItem = (itemId: number, qty: number) => ({ itemId, category: null, qty });

async function seeded() {
  const db = createTestDb();
  await addCostItem(db, wood, null);
  await addCostItem(
    db,
    { ...wood, name: "Bustina", unit: "pz", packQty: 10, packPriceCents: 200 },
    null,
  );
  db.raw.exec(
    "INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('Pacchetto', 500, '2026-01-01')",
  );
  return db;
}

describe("costi su D1", () => {
  it("impostazioni predefinite dalla migrazione", async () => {
    const { settings, items } = await getCostData(createTestDb());
    expect(items).toEqual([]);
    expect(settings).toEqual({
      regime: "privato",
      coefficient_pct: 67,
      tax_pct: 15,
      contributions_pct: 0,
      target_margin_pct: 70,
      promo_margin_pct: 50,
    });
  });

  it("formula con riga di categoria, testata modificata a parte", async () => {
    const db = await seeded();
    const { items, products } = await getCostData(db);
    const [bag, legno] = items; // in ordine di nome
    expect([bag.name, legno.name]).toEqual(["Bustina", "Legno"]);
    await updateFormula(
      db,
      products[0].id,
      {
        ...head,
        lines: [
          onItem(legno.id, 3),
          { itemId: null, category: "fragranza", qty: 2 },
          onItem(999, 1), // voce inesistente: ignorata
        ],
      },
      null,
    );
    await updateCostProductHead(
      db,
      products[0].id,
      { name: "Pacco", description: "x", salePriceCents: 650 },
      null,
    );
    let data = await getCostData(db);
    expect(data.products[0]).toMatchObject({
      name: "Pacco",
      description: "x",
      sale_price_cents: 650,
    });
    expect(data.recipe).toEqual([
      { product_id: products[0].id, item_id: legno.id, category: null, qty: 3 },
      { product_id: products[0].id, item_id: null, category: "fragranza", qty: 2 },
    ]);

    await updateFormula(db, products[0].id, { ...head, lines: [onItem(bag.id, 1)] }, null);
    data = await getCostData(db);
    expect(data.recipe.map((r) => r.item_id)).toEqual([bag.id]);
    expect(data.products[0].sale_price_cents).toBe(650); // la formula non tocca il prezzo
  });

  it("voce e prodotto non si eliminano se usati da una produzione", async () => {
    const db = await seeded();
    const { items, products } = await getCostData(db);
    const bag = items.find((i) => i.name === "Bustina")!;
    db.raw.exec(
      `INSERT INTO productions (product_id, fragrance_item_id, qty, created_at)
       VALUES (${products[0].id}, ${bag.id}, 1, '2026-01-01')`,
    );
    expect(await deleteCostItem(db, bag.id)).toBe(false);
    expect(await deleteCostProduct(db, products[0].id)).toBe(false);
  });

  it("modifica ed elimina le voci (solo se non usate)", async () => {
    const db = await seeded();
    const { items, products } = await getCostData(db);
    const legno = items.find((i) => i.name === "Legno")!;
    await updateCostItem(
      db,
      legno.id,
      { ...wood, packPriceCents: 3600, note: "Nuovo prezzo" },
      null,
    );
    const after = (await getCostData(db)).items.find((i) => i.id === legno.id)!;
    expect([after.pack_price_cents, after.note]).toEqual([3600, "Nuovo prezzo"]);

    await updateFormula(db, products[0].id, { ...head, lines: [onItem(legno.id, 3)] }, null);
    expect(await deleteCostItem(db, legno.id)).toBe(false);
    const bag = items.find((i) => i.name === "Bustina")!;
    expect(await deleteCostItem(db, bag.id)).toBe(true);
    expect((await getCostData(db)).items.map((i) => i.name)).toEqual(["Legno"]);
  });

  it("salva le impostazioni", async () => {
    const db = createTestDb();
    const s = {
      regime: "forfettario" as const,
      coefficient_pct: 40,
      tax_pct: 5,
      contributions_pct: 10,
      target_margin_pct: 65,
      promo_margin_pct: 45,
    };
    await updateCostSettings(db, s, null);
    expect((await getCostData(db)).settings).toEqual(s);
  });

  it("crea ed elimina un prodotto con la ricetta", async () => {
    const db = await seeded();
    const { items } = await getCostData(db);
    const legno = items.find((i) => i.name === "Legno")!;
    await createCostProduct(
      db,
      {
        name: "Nuovo",
        description: "Prova",
        salePriceCents: 800,
        lines: [onItem(legno.id, 5)],
      },
      null,
    );
    let data = await getCostData(db);
    expect(data.products.map((p) => [p.name, p.sort])).toEqual([
      ["Pacchetto", 0],
      ["Nuovo", 1],
    ]);
    const nuovo = data.products[1];
    expect(nuovo.description).toBe("Prova");
    expect(data.recipe).toEqual([
      { product_id: nuovo.id, item_id: legno.id, category: null, qty: 5 },
    ]);

    expect(await deleteCostProduct(db, nuovo.id)).toBe(true);
    data = await getCostData(db);
    expect(data.products.map((p) => p.name)).toEqual(["Pacchetto"]);
    expect(data.recipe).toEqual([]);
    expect(await deleteCostItem(db, legno.id)).toBe(true); // non più usata
  });
});
