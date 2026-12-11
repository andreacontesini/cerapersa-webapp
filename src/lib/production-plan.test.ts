import { describe, expect, it } from "vitest";
import type { CostItem, CostProduct, RecipeLine } from "./costs";
import type { Fragrance } from "./fragrances";
import {
  calculate,
  ceilUnit,
  fragrancesFor,
  leftovers,
  parsePlanInput,
  planSummary,
  whatYouCanMake,
  type PlanData,
} from "./production-plan";

// Valori di esempio, non dati veri
const item = (
  id: number,
  name: string,
  unit: CostItem["unit"],
  packQty: number,
  category = "altro",
): CostItem => ({
  id,
  code: category === "fragranza" ? "fragranza" : null,
  name,
  unit,
  pack_qty: packQty,
  pack_price_cents: 100,
  supplier: null,
  url: null,
  note: null,
  category: category as CostItem["category"],
  stock_qty: 0,
  updated_at: "x",
  updated_by: null,
});
const product = (id: number, name: string, kind: CostProduct["kind"]): CostProduct => ({
  id,
  code: null,
  name,
  description: null,
  sale_price_cents: 2000,
  sort: id,
  kind,
  updated_at: "x",
  updated_by: null,
});
const frag = (id: number, name: string, uses: Fragrance["uses"], stock: number): Fragrance => ({
  id,
  name,
  original_name: null,
  supplier: `Fornitore ${id}`,
  url: null,
  uses,
  stock_g: stock,
  note: null,
  updated_at: "x",
  updated_by: null,
});

const items = [
  item(1, "Cera", "g", 5000),
  item(2, "Fragranza", "g", 100, "fragranza"),
  item(3, "Bicchiere", "pz", 6),
  item(4, "Alcool", "g", 9684),
  item(5, "Stick", "stick", 1),
];
const products = [
  product(10, "Candela", "candela"),
  product(11, "Spray", "spray"),
  product(12, "Palo", "altro"),
];
const recipe: RecipeLine[] = [
  { product_id: 10, item_id: 1, category: null, qty: 180.5 },
  { product_id: 10, item_id: 2, category: null, qty: 16.4 },
  { product_id: 10, item_id: 3, category: null, qty: 1 },
  { product_id: 11, item_id: 4, category: null, qty: 152 },
  { product_id: 11, item_id: 2, category: null, qty: 23 },
  { product_id: 12, item_id: 5, category: null, qty: 3 },
];
const fragrances = [
  frag(1, "Lavanda", "candele", 50),
  frag(2, "Mare", "spray", 0),
  frag(3, "Bosco", "entrambi", 40),
  frag(4, "Ambra", "candele", 8),
];
const d: PlanData = { products, recipe, items, fragrances };

describe("calcolatore", () => {
  it("arrotonda per eccesso", () => {
    expect(ceilUnit(3.0000000000000004)).toBe(3);
    expect(ceilUnit(3.01)).toBe(4);
  });

  it("filtra le fragranze per tipo di prodotto", () => {
    expect(fragrancesFor(products[0], fragrances).map((f) => f.name)).toEqual([
      "Ambra",
      "Bosco",
      "Lavanda",
    ]);
    expect(fragrancesFor(products[1], fragrances).map((f) => f.name)).toEqual(["Bosco", "Mare"]);
  });

  it("6 candele Lavanda: fragranza dalla giacenza, il resto in totale e confezioni", () => {
    const r = calculate(10, 1, 6, d);
    expect(r).toEqual({
      ok: true,
      value: {
        fragrance: { fragrance: fragrances[0], need: 99, stock: 50, missing: 49 }, // 16,4 × 6 = 98,4 → 99
        items: [
          { item: items[2], need: 6, packs: 1 },
          { item: items[0], need: 1083, packs: 1 }, // 180,5 × 6 = 1083
        ],
      },
    });
  });

  it("errori: fragranza mancante, sbagliata, prodotto senza formula", () => {
    expect(calculate(10, null, 1, d)).toEqual({ ok: false, error: "Scegli la fragranza." });
    expect(calculate(10, 99, 1, d)).toEqual({ ok: false, error: "Fragranza non trovata." });
    expect(calculate(10, 2, 1, d)).toEqual({ ok: false, error: "Mare non è adatta a Candela." });
    expect(calculate(99, null, 1, d)).toEqual({ ok: false, error: "Prodotto non trovato." });
    expect(calculate(12, null, 2, d)).toMatchObject({ ok: true, value: { fragrance: null } });
  });

  it("valida l'input del piano", () => {
    expect(parsePlanInput({ productId: 10, fragranceId: "3", qty: "6" })).toEqual({
      ok: true,
      value: { productId: 10, fragranceId: 3, qty: 6 },
    });
    expect(parsePlanInput({ productId: 12, fragranceId: "", qty: "2" })).toEqual({
      ok: true,
      value: { productId: 12, fragranceId: null, qty: 2 },
    });
    expect(parsePlanInput({ productId: 10, fragranceId: "", qty: "0" }).ok).toBe(false);
    expect(parsePlanInput({ productId: 10, fragranceId: "", qty: "1,5" }).ok).toBe(false);
    expect(parsePlanInput({ productId: 10, fragranceId: "", qty: "10000" }).ok).toBe(false);
    expect(parsePlanInput({ productId: "x", fragranceId: "", qty: "1" }).ok).toBe(false);
  });
});

describe("riepilogo del piano", () => {
  it("somma le righe, calcola quanto manca e raccoglie gli errori", () => {
    const s = planSummary(
      [
        { id: 1, product_id: 10, fragrance_id: 3, qty: 2 }, // Bosco 32,8 g
        { id: 2, product_id: 11, fragrance_id: 3, qty: 1 }, // Bosco 23 g
        { id: 3, product_id: 12, fragrance_id: null, qty: 2 },
        { id: 4, product_id: 10, fragrance_id: null, qty: 1 }, // fragranza eliminata
        { id: 5, product_id: 99, fragrance_id: null, qty: 1 },
      ],
      d,
    );
    expect(s.fragrances).toEqual([{ fragrance: fragrances[2], need: 56, stock: 40, missing: 16 }]);
    expect(s.items.map((i) => [i.item.name, i.need, i.packs])).toEqual([
      ["Alcool", 152, 1],
      ["Bicchiere", 2, 1],
      ["Cera", 361, 1],
      ["Stick", 6, 6],
    ]);
    expect(s.errors).toEqual([
      "Candela: fragranza eliminata, scegline un'altra.",
      "Una riga del piano usa un prodotto che non esiste più.",
    ]);
  });

  it("niente manca se la giacenza basta", () => {
    const s = planSummary([{ id: 1, product_id: 10, fragrance_id: 1, qty: 3 }], d);
    expect(s.fragrances[0]).toMatchObject({ need: 50, stock: 50, missing: 0 }); // 49,2 → 50
  });
});

describe("consigli", () => {
  it("cosa puoi fare con quello che hai", () => {
    expect(whatYouCanMake(d).map((r) => [r.fragrance.name, r.product.name, r.pieces])).toEqual([
      ["Lavanda", "Candela", 3],
      ["Bosco", "Candela", 2],
      ["Bosco", "Spray", 1],
    ]);
  });

  it("fondi da finire: meno di 4 pezzi del prodotto che ne usa meno", () => {
    expect(leftovers(d).map((r) => [r.fragrance.name, r.product.name, r.pieces])).toEqual([
      ["Ambra", "Candela", 0],
      ["Bosco", "Candela", 2],
      ["Lavanda", "Candela", 3],
    ]);
  });
});
