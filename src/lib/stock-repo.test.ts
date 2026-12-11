import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  addToPlan,
  clearPlan,
  correctStock,
  deleteStockItem,
  getStockData,
  markProduced,
  receiveStock,
  removePlanRow,
  saveFormula,
  saveStockItem,
  setPlanQty,
} from "./stock-repo";

// Valori di esempio, non dati veri
const input = (
  name: string,
  category: "ingredienti" | "accessori" | "fragranze",
  unit: "g" | "ml" | "pz",
  uses: "candele" | "spray" | "entrambi" = "candele",
) => ({
  name,
  category,
  unit,
  uses,
  originalName: null,
  supplier: null,
  url: null,
  note: null,
});

async function seeded() {
  const db = createTestDb();
  await saveStockItem(db, null, input("Cera", "ingredienti", "g"), 1);
  await saveStockItem(db, null, input("Bicchiere", "accessori", "pz"), 1);
  await saveStockItem(db, null, input("Bosco", "fragranze", "g", "entrambi"), 1);
  const id = async (name: string) =>
    (await getStockData(db)).items.find((i) => i.name === name)!.id;
  const ids = {
    cera: await id("Cera"),
    bicchiere: await id("Bicchiere"),
    bosco: await id("Bosco"),
  };
  await saveFormula(db, "candela", {
    fragranceQty: 16.4,
    lines: [
      { itemId: ids.cera, qty: 182.26 },
      { itemId: ids.bicchiere, qty: 1 },
    ],
  });
  return { db, ids };
}

const stock = async (db: ReturnType<typeof createTestDb>, id: number) =>
  (await getStockData(db)).items.find((i) => i.id === id)!.stock_qty;
const movements = (db: ReturnType<typeof createTestDb>) =>
  db.raw
    .prepare("SELECT item_id, kind, delta, stock_after, note FROM stock_movements ORDER BY id")
    .all();

describe("magazzino su D1", () => {
  it("nuovo, modifica, doppioni senza maiuscole, cambio di categoria vietato", async () => {
    const { db, ids } = await seeded();
    expect(await saveStockItem(db, null, input("cera", "ingredienti", "g"), 1)).toBe("duplicate");
    expect(await saveStockItem(db, ids.cera, input("Cera di soia", "ingredienti", "g"), 1)).toBe(
      "ok",
    );
    expect(await saveStockItem(db, ids.cera, input("Cera di soia", "fragranze", "g"), 1)).toBe(
      "category",
    );
    expect(await saveStockItem(db, 999, input("X", "accessori", "pz"), 1)).toBe("missing");
    expect((await getStockData(db)).items.map((i) => i.name)).toEqual([
      "Bicchiere",
      "Bosco",
      "Cera di soia",
    ]);
  });

  it("arrivo e correzione registrano il movimento", async () => {
    const { db, ids } = await seeded();
    expect(await receiveStock(db, ids.bosco, 98.4, 1)).toBe(true);
    expect(await correctStock(db, ids.bosco, 90, 1)).toBe(true);
    expect(await receiveStock(db, 999, 1, 1)).toBe(false);
    expect(await stock(db, ids.bosco)).toBe(90);
    expect(movements(db)).toEqual([
      { item_id: ids.bosco, kind: "arrivo", delta: 98.4, stock_after: 98.4, note: null },
      { item_id: ids.bosco, kind: "correzione", delta: -8.4, stock_after: 90, note: null },
    ]);
  });

  it("non si elimina un elemento usato in una formula o nella produzione", async () => {
    const { db, ids } = await seeded();
    expect(await deleteStockItem(db, ids.cera)).toBe("used");
    await addToPlan(db, "candela", ids.bosco, 1, 1);
    expect(await deleteStockItem(db, ids.bosco)).toBe("used");
    await clearPlan(db);
    expect(await deleteStockItem(db, ids.bosco)).toBe("ok");
    expect(await deleteStockItem(db, ids.bosco)).toBe("missing");
  });

  it("la formula si sostituisce e prende solo voci adatte al tipo", async () => {
    const { db, ids } = await seeded();
    await saveStockItem(db, null, input("Alcool", "ingredienti", "ml", "spray"), 1);
    const alcool = (await getStockData(db)).items.find((i) => i.name === "Alcool")!.id;
    await saveFormula(db, "candela", {
      fragranceQty: 20,
      lines: [
        { itemId: ids.cera, qty: 100 },
        { itemId: alcool, qty: 5 }, // solo spray: ignorato
        { itemId: ids.bosco, qty: 5 }, // fragranza: ignorata
      ],
    });
    const f = (await getStockData(db)).formula.map((l) => [l.kind, l.item_id, l.qty]);
    expect(f).toEqual([
      ["candela", null, 20],
      ["candela", ids.cera, 100],
    ]);
  });

  it("produzione: somma fino a 9999, pezzi, togli", async () => {
    const { db, ids } = await seeded();
    await addToPlan(db, "candela", ids.bosco, 6, 1);
    await addToPlan(db, "candela", ids.bosco, 9998, 1);
    await addToPlan(db, "spray", ids.bosco, 2, 1);
    let plan = (await getStockData(db)).plan;
    expect(plan.map((r) => [r.kind, r.qty])).toEqual([
      ["candela", 9999],
      ["spray", 2],
    ]);
    expect(await setPlanQty(db, plan[0].id, 6, 1)).toBe(true);
    expect(await setPlanQty(db, 999, 6, 1)).toBe(false);
    await removePlanRow(db, plan[1].id);
    plan = (await getStockData(db)).plan;
    expect(plan.map((r) => [r.kind, r.qty])).toEqual([["candela", 6]]);
  });

  it("Prodotta: scala il magazzino col decimale esatto, registra e toglie la riga", async () => {
    const { db, ids } = await seeded();
    await receiveStock(db, ids.bosco, 98.4, 1);
    await receiveStock(db, ids.cera, 2000, 1);
    await receiveStock(db, ids.bicchiere, 6, 1);
    await addToPlan(db, "candela", ids.bosco, 6, 1);
    const [row] = (await getStockData(db)).plan;
    expect(await markProduced(db, row.id, 1)).toEqual({ ok: true, label: "6 candele Bosco" });
    expect(await stock(db, ids.bosco)).toBe(0); // 98,4 − 98,4
    expect(await stock(db, ids.cera)).toBe(906.44); // 2000 − 1093,56
    expect(await stock(db, ids.bicchiere)).toBe(0);
    expect((await getStockData(db)).plan).toEqual([]);
    const prod = db.raw
      .prepare(
        "SELECT item_id, delta, note FROM stock_movements WHERE kind = 'produzione' ORDER BY id",
      )
      .all();
    expect(prod).toEqual([
      { item_id: ids.bosco, delta: -98.4, note: "6 candele Bosco" },
      { item_id: ids.bicchiere, delta: -6, note: "6 candele Bosco" },
      { item_id: ids.cera, delta: -1093.56, note: "6 candele Bosco" },
    ]);
    expect(await markProduced(db, row.id, 1)).toEqual({
      ok: false,
      error: "Riga non trovata: forse è già stata segnata come prodotta.",
    });
  });

  it("Prodotta bloccata se manca qualcosa: nulla cambia", async () => {
    const { db, ids } = await seeded();
    await receiveStock(db, ids.bosco, 200, 1);
    await receiveStock(db, ids.cera, 2000, 1);
    await receiveStock(db, ids.bicchiere, 4, 1);
    await addToPlan(db, "candela", ids.bosco, 6, 1);
    const [row] = (await getStockData(db)).plan;
    expect(await markProduced(db, row.id, 1)).toEqual({
      ok: false,
      error: "Non basta: Bicchiere: servono 6 pz, ne hai 4 pz.",
    });
    expect(await stock(db, ids.bosco)).toBe(200);
    expect((await getStockData(db)).plan).toHaveLength(1);
  });

  it("Prodotta con fragranza diventata non adatta: errore, nulla cambia", async () => {
    const { db, ids } = await seeded();
    await receiveStock(db, ids.bosco, 200, 1);
    await addToPlan(db, "candela", ids.bosco, 1, 1);
    await saveStockItem(db, ids.bosco, input("Bosco", "fragranze", "g", "spray"), 1);
    const [row] = (await getStockData(db)).plan;
    expect(await markProduced(db, row.id, 1)).toEqual({
      ok: false,
      error: "Bosco non è segnata per le candele.",
    });
    expect(await stock(db, ids.bosco)).toBe(200);
  });
});
