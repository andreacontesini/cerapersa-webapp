import { describe, expect, it } from "vitest";
import type { FormulaLine, StockItem } from "./stock";
import {
  canMake,
  fragrancesFor,
  needsFor,
  planTotals,
  shoppingList,
  toBuy,
  shortages,
  withPlanReserved,
  type StockData,
} from "./stock-production";

// Valori di esempio, non dati veri
const item = (
  id: number,
  name: string,
  category: StockItem["category"],
  unit: StockItem["unit"],
  uses: StockItem["uses"],
  stock: number,
): StockItem => ({
  id,
  name,
  category,
  unit,
  uses,
  stock_qty: stock,
  original_name: null,
  supplier: null,
  url: null,
  note: null,
  updated_at: "x",
  updated_by: null,
});

const cera = item(1, "Cera", "ingredienti", "g", "candele", 5000);
const bicchiere = item(2, "Bicchiere", "accessori", "pz", "candele", 4);
const alcool = item(3, "Alcool", "ingredienti", "ml", "spray", 1000);
const lavanda = item(10, "Lavanda", "fragranze", "g", "candele", 50);
const mare = item(11, "Mare", "fragranze", "g", "spray", 0);
const bosco = item(12, "Bosco", "fragranze", "g", "entrambi", 98.4);
const ambra = item(13, "Ambra", "fragranze", "g", "candele", 8);
const items = [cera, bicchiere, alcool, lavanda, mare, bosco, ambra];
const formula: FormulaLine[] = [
  { id: 1, kind: "candela", item_id: 1, qty: 182.26 },
  { id: 2, kind: "candela", item_id: null, qty: 16.4 },
  { id: 3, kind: "candela", item_id: 2, qty: 1 },
  { id: 4, kind: "spray", item_id: null, qty: 23 },
  { id: 5, kind: "spray", item_id: 3, qty: 152 },
];
const d: StockData = { items, formula, plan: [] };

describe("fabbisogno", () => {
  it("fragranze per tipo, in ordine di nome", () => {
    expect(fragrancesFor("candela", items).map((i) => i.name)).toEqual([
      "Ambra",
      "Bosco",
      "Lavanda",
    ]);
    expect(fragrancesFor("spray", items).map((i) => i.name)).toEqual(["Bosco", "Mare"]);
  });

  it("6 candele Lavanda: fragranza, poi materie per nome, per eccesso", () => {
    const r = needsFor("candela", 10, 6, d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.map((n) => [n.item.name, n.need, n.stock, n.missing])).toEqual([
      ["Lavanda", 99, 50, 49], // 16,4 × 6 = 98,4 → 99; mancano 48,4 → 49
      ["Bicchiere", 6, 4, 2],
      ["Cera", 1094, 5000, 0], // 182,26 × 6 = 1093,56 → 1094
    ]);
    expect(shortages(r.value).map((n) => n.item.name)).toEqual(["Lavanda", "Bicchiere"]);
  });

  it("giacenza uguale al fabbisogno col decimale: non manca nulla", () => {
    const r = needsFor("candela", 12, 6, {
      ...d,
      items: items.map((i) => (i.id === 2 ? { ...i, stock_qty: 6 } : i)),
    });
    expect(r.ok && shortages(r.value)).toEqual([]); // Bosco: 98,4 g in casa, servono 98,39999…
  });

  it("errori: fragranza mancante, non adatta, formula senza fragranza", () => {
    expect(needsFor("candela", 99, 1, d)).toEqual({ ok: false, error: "Fragranza non trovata." });
    expect(needsFor("candela", 11, 1, d)).toEqual({
      ok: false,
      error: "Mare non è segnata per le candele.",
    });
    expect(needsFor("candela", 10, 1, { ...d, formula: [] })).toEqual({
      ok: false,
      error: "La formula delle candele non ha la riga Fragranza.",
    });
  });
});

describe("cosa puoi realizzare", () => {
  it("pezzi con tutte le materie, chi limita, fondi da finire", () => {
    const r = canMake("candela", d);
    expect(r.rows.map((x) => [x.fragrance.name, x.pieces, x.limit.name])).toEqual([
      ["Bosco", 4, "Bicchiere"], // fragranza per 6, bicchieri 4
      ["Lavanda", 3, "Lavanda"], // 50 / 16,4 = 3,04
    ]);
    expect(r.leftovers.map((i) => i.name)).toEqual(["Ambra"]); // 8 g < 16,4 g
  });

  it("a parità vince la fragranza; formula senza fragranza: niente", () => {
    const tie = { ...d, items: items.map((i) => (i.id === 2 ? { ...i, stock_qty: 3 } : i)) };
    expect(
      canMake("candela", tie).rows.find((x) => x.fragrance.name === "Lavanda")?.limit.name,
    ).toBe("Lavanda");
    expect(canMake("candela", { ...d, formula: [] })).toEqual({ rows: [], leftovers: [] });
  });
});

describe("lista della spesa", () => {
  it("somma per materia fra candele e spray, gruppi Fragranze, Ingredienti, Accessori", () => {
    const s = shoppingList({
      ...d,
      plan: [
        { id: 1, kind: "candela", fragrance_id: 12, qty: 2 }, // Bosco 32,8
        { id: 2, kind: "spray", fragrance_id: 12, qty: 1 }, // Bosco 23
        { id: 3, kind: "candela", fragrance_id: 10, qty: 1 },
      ],
    });
    expect(s.errors).toEqual([]);
    expect(
      s.groups.map((g) => [g.category, g.needs.map((n) => [n.item.name, n.need, n.missing])]),
    ).toEqual([
      [
        "fragranze",
        [
          ["Bosco", 56, 0],
          ["Lavanda", 17, 0],
        ],
      ], // 55,8 → 56; 98,4 in casa
      [
        "ingredienti",
        [
          ["Alcool", 152, 0],
          ["Cera", 547, 0],
        ],
      ], // 182,26 × 3 = 546,78
      ["accessori", [["Bicchiere", 3, 0]]],
    ]);
  });

  it("fragranza diventata non adatta: errore, il resto continua", () => {
    const s = shoppingList({
      ...d,
      plan: [
        { id: 1, kind: "spray", fragrance_id: 10, qty: 1 }, // Lavanda è solo per candele
        { id: 2, kind: "spray", fragrance_id: 11, qty: 1 },
      ],
    });
    expect(s.errors).toEqual(["Spray: Lavanda non è segnata per gli spray."]);
    expect(s.groups[0].needs.map((n) => [n.item.name, n.missing])).toEqual([["Mare", 23]]);
  });
});

describe("disponibile tolta la produzione in programma", () => {
  const bottiglia = item(20, "Bottiglia", "accessori", "pz", "spray", 50);
  const iris = item(21, "Iris", "fragranze", "g", "spray", 1000);
  const sprayData: StockData = {
    items: [alcool, bottiglia, iris, bosco, bicchiere, cera, lavanda],
    formula: [
      { id: 4, kind: "spray", item_id: null, qty: 23 },
      { id: 5, kind: "spray", item_id: 3, qty: 10 },
      { id: 6, kind: "spray", item_id: 20, qty: 1 },
      { id: 1, kind: "candela", item_id: 1, qty: 182.26 },
      { id: 2, kind: "candela", item_id: null, qty: 16.4 },
      { id: 3, kind: "candela", item_id: 2, qty: 1 },
    ],
    plan: [{ id: 1, kind: "spray", fragrance_id: 21, qty: 20 }],
  };

  it("50 bottiglie, 20 spray di Iris in programma: 30 disponibili, anche la fragranza impegnata", () => {
    const { data, reserved } = withPlanReserved(sprayData);
    const stockOf = (id: number) => data.items.find((i) => i.id === id)!.stock_qty;
    expect(stockOf(20)).toBe(30);
    expect(stockOf(21)).toBe(1000 - 20 * 23);
    expect(reserved.get(20)).toBe(20);
    // Il calcolatore confronta con il disponibile
    const n = needsFor("spray", 21, 31, data);
    expect(n.ok && n.value.find((x) => x.item.id === 20)).toMatchObject({
      need: 31,
      stock: 30,
      missing: 1,
    });
    // Cosa puoi realizzare: al massimo 30 spray (bottiglie)
    expect(canMake("spray", data).rows.find((r) => r.fragrance.id === 21)).toMatchObject({
      pieces: 23,
    });
  });

  it("candele e spray insieme, mai sotto zero, senza programma non cambia niente", () => {
    const { data } = withPlanReserved({
      ...sprayData,
      plan: [
        { id: 1, kind: "spray", fragrance_id: 12, qty: 2 }, // Bosco 46 g
        { id: 2, kind: "candela", fragrance_id: 12, qty: 5 }, // Bosco 82 g, bicchieri 5 su 4
      ],
    });
    const stockOf = (id: number) => data.items.find((i) => i.id === id)!.stock_qty;
    expect(stockOf(12)).toBe(0); // 98,4 − 128 → 0
    expect(stockOf(2)).toBe(0);
    expect(withPlanReserved(d).data.items).toEqual(d.items);
  });
});

describe("da comprare e totali", () => {
  it("solo le materie che mancano, per gruppo; le altre contate", () => {
    const s = shoppingList({
      ...d,
      plan: [
        { id: 1, kind: "candela", fragrance_id: 10, qty: 6 }, // Lavanda 98,4 su 50; bicchieri 6 su 4
        { id: 2, kind: "spray", fragrance_id: 12, qty: 1 },
      ],
    });
    const b = toBuy(s.groups);
    expect(b.groups.map((g) => [g.category, g.needs.map((n) => [n.item.name, n.missing])])).toEqual(
      [
        ["fragranze", [["Lavanda", 49]]],
        ["accessori", [["Bicchiere", 2]]],
      ],
    );
    expect(b.enough.map((n) => n.item.name)).toEqual(["Bosco", "Alcool", "Cera"]);
    expect(toBuy([]).groups).toEqual([]);
  });

  it("pezzi da produrre per tipo", () => {
    expect(
      planTotals([
        { id: 1, kind: "candela", fragrance_id: 10, qty: 6 },
        { id: 2, kind: "candela", fragrance_id: 12, qty: 4 },
        { id: 3, kind: "spray", fragrance_id: 12, qty: 20 },
      ]),
    ).toEqual({ candela: 10, spray: 20 });
    expect(planTotals([])).toEqual({ candela: 0, spray: 0 });
  });
});
