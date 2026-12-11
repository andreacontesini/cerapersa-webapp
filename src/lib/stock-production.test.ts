import { describe, expect, it } from "vitest";
import type { FormulaLine, StockItem } from "./stock";
import {
  canMake,
  fragrancesFor,
  needsFor,
  shoppingList,
  shortages,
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
