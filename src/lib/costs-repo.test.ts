import { describe, expect, it } from "vitest";
import {
  addCostItem,
  createCostProduct,
  deleteCostItem,
  deleteCostProduct,
  getCostData,
  updateCostItem,
  updateCostProduct,
  updateCostSettings,
} from "./costs-repo";
import { createTestDb } from "./db/sqlite-test";

const wood = {
  name: "Legno",
  unit: "stick" as const,
  packQty: 100,
  packPriceCents: 3000,
  supplier: "Fornitore",
  url: null,
  note: null,
};

const head = { name: "Pacchetto", description: null };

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

  it("modifica prezzo e ricetta del prodotto", async () => {
    const db = await seeded();
    const { items, products } = await getCostData(db);
    const [bag, legno] = items; // in ordine di nome
    expect([bag.name, legno.name]).toEqual(["Bustina", "Legno"]);
    await updateCostProduct(
      db,
      products[0].id,
      {
        ...head,
        salePriceCents: 600,
        lines: [
          { itemId: legno.id, qty: 3 },
          { itemId: 999, qty: 1 }, // voce inesistente: ignorata
        ],
      },
      null,
    );
    let data = await getCostData(db);
    expect(data.products[0].sale_price_cents).toBe(600);
    expect(data.recipe).toEqual([{ product_id: products[0].id, item_id: legno.id, qty: 3 }]);

    await updateCostProduct(
      db,
      products[0].id,
      { ...head, salePriceCents: 600, lines: [{ itemId: bag.id, qty: 1 }] },
      null,
    );
    data = await getCostData(db);
    expect(data.recipe.map((r) => r.item_id)).toEqual([bag.id]);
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

    await updateCostProduct(
      db,
      products[0].id,
      { ...head, salePriceCents: 500, lines: [{ itemId: legno.id, qty: 3 }] },
      null,
    );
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
        lines: [{ itemId: legno.id, qty: 5 }],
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
    expect(data.recipe).toEqual([{ product_id: nuovo.id, item_id: legno.id, qty: 5 }]);

    await deleteCostProduct(db, nuovo.id);
    data = await getCostData(db);
    expect(data.products.map((p) => p.name)).toEqual(["Pacchetto"]);
    expect(data.recipe).toEqual([]);
    expect(await deleteCostItem(db, legno.id)).toBe(true); // non più usata
  });
});
