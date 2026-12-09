import { describe, expect, it } from "vitest";
import type { CostItem, CostProduct, RecipeLine } from "./costs";
import {
  ceilUnit,
  decodePlan,
  encodePlan,
  formulaNeeds,
  maxPieces,
  parseArrivalInput,
  parseCountInput,
  parseProductionInput,
  parseUseInput,
  producibleTable,
  productionLine,
  shoppingList,
  shortages,
  totalFor,
} from "./materials";

const mat = (id: number, name: string, over: Partial<CostItem> = {}): CostItem => ({
  id,
  code: null,
  name,
  unit: "pz",
  pack_qty: 1,
  pack_price_cents: 100,
  supplier: null,
  url: null,
  note: null,
  category: "altro",
  stock_qty: 0,
  updated_at: "2026-01-01",
  updated_by: null,
  ...over,
});
const prod = (id: number, name: string): CostProduct => ({
  id,
  code: null,
  name,
  description: null,
  sale_price_cents: 2000,
  sort: id,
  updated_at: "2026-01-01",
  updated_by: null,
});

// Valori di esempio, non dati veri (il repository è pubblico)
const cera = mat(1, "Cera", {
  unit: "g",
  pack_qty: 5000,
  pack_price_cents: 4000,
  stock_qty: 1000,
  supplier: "Candele Srl",
});
const bicchiere = mat(2, "Bicchiere", {
  stock_qty: 3,
  pack_qty: 12,
  pack_price_cents: 1200,
  supplier: "Vetri",
});
const lavanda = mat(3, "Lavanda", {
  unit: "g",
  category: "fragranza",
  stock_qty: 100,
  pack_qty: 100,
  pack_price_cents: 600,
  supplier: "Candele Srl",
});
const fico = mat(4, "Fico", {
  unit: "g",
  category: "fragranza",
  stock_qty: 10,
  pack_qty: 100,
  pack_price_cents: 600,
});
const items = [cera, bicchiere, lavanda, fico];
const candela = prod(7, "Candela");
const recipe: RecipeLine[] = [
  { product_id: 7, item_id: 1, category: null, qty: 180 },
  { product_id: 7, item_id: 2, category: null, qty: 1 },
  { product_id: 7, item_id: null, category: "fragranza", qty: 18.5 },
];

describe("arrotondamenti", () => {
  it("per eccesso all'unità, senza farsi ingannare dai decimali", () => {
    expect(ceilUnit(25.05)).toBe(26);
    expect(ceilUnit(0.1 * 3 * 10)).toBe(3); // 3.0000000000000004
    expect(totalFor(8.35, 3)).toBe(26);
    expect(totalFor(25.4, 10)).toBe(254);
  });
});

describe("fabbisogni e pezzi realizzabili", () => {
  it("la riga fragranza diventa la fragranza scelta", () => {
    const r = formulaNeeds(7, recipe, items, 3);
    expect(r.ok && r.value.map((n) => [n.item.name, n.perPiece])).toEqual([
      ["Cera", 180],
      ["Bicchiere", 1],
      ["Lavanda", 18.5],
    ]);
  });

  it("senza fragranza o con una voce che non è fragranza: errore", () => {
    expect(formulaNeeds(7, recipe, items, null)).toEqual({
      ok: false,
      error: "Scegli la fragranza.",
    });
    expect(formulaNeeds(7, recipe, items, 1)).toEqual({
      ok: false,
      error: "Fragranza non valida.",
    });
  });

  it("fragranze con unità diverse: errore", () => {
    const misto = [...items, mat(5, "Ambra", { unit: "ml", category: "fragranza" })];
    expect(formulaNeeds(7, recipe, misto, 3)).toEqual({
      ok: false,
      error: "Le fragranze hanno unità diverse: usa la stessa per tutte.",
    });
  });

  it("pezzi per difetto e voce limitante, coerenti con l'arrotondamento per eccesso", () => {
    const r = formulaNeeds(7, recipe, items, 3);
    if (!r.ok) throw new Error(r.error);
    // cera 1000/180 = 5, bicchieri 3, lavanda 100/18,5 = 5 → 3 per i bicchieri
    expect(maxPieces(r.value)).toMatchObject({
      pieces: 3,
      limiting: { item: { name: "Bicchiere" } },
    });
    // 25,5 g con 8,5 g a pezzo: 3 pezzi = 25,5 → 26 g per eccesso, non bastano → 2
    const one = [{ item: mat(9, "X", { unit: "g", stock_qty: 25.5 }), perPiece: 8.5 }];
    expect(maxPieces(one).pieces).toBe(2);
    expect(maxPieces([{ item: mat(9, "X", { stock_qty: -4 }), perPiece: 1 }]).pieces).toBe(0);
  });

  it("tabella formula × fragranza con il massimo senza fragranza", () => {
    const rows = producibleTable([candela], recipe, items);
    expect(
      rows.map((r) => [
        r.fragrance?.name,
        r.pieces,
        r.limitingName,
        r.piecesWithoutFragrance,
        r.limitingWithoutFragrance,
      ]),
    ).toEqual([
      ["Fico", 0, "Fico", 3, "Bicchiere"],
      ["Lavanda", 3, "Bicchiere", 3, "Bicchiere"],
    ]);
  });

  it("formula con fragranza ma nessuna fragranza in archivio: messaggio", () => {
    expect(producibleTable([candela], recipe, [cera, bicchiere])).toEqual([
      expect.objectContaining({
        productName: "Candela",
        pieces: 0,
        error: "Nessuna fragranza tra le materie prime.",
      }),
    ]);
  });

  it("mancanze per una produzione", () => {
    const r = formulaNeeds(7, recipe, items, 4);
    if (!r.ok) throw new Error(r.error);
    expect(shortages(r.value, 2).map((s) => [s.item.name, s.need, s.stock])).toEqual([
      ["Fico", 37, 10],
    ]);
  });
});

describe("piano e lista della spesa", () => {
  it("codifica e decodifica, righe non valide ignorate", () => {
    const plan = [
      { productId: 7, fragranceId: 3, qty: 20 },
      { productId: 8, fragranceId: null, qty: 5 },
    ];
    expect(encodePlan(plan)).toBe("7:3:20,8::5");
    expect(decodePlan("7:3:20,8::5")).toEqual(plan);
    expect(decodePlan("abc,7:3:0,7:x:2,9::3")).toEqual([
      { productId: 9, fragranceId: null, qty: 3 },
    ]);
    expect(decodePlan(undefined)).toEqual([]);
  });

  it("confezioni da comprare per fornitore, voci già in casa a parte", () => {
    const list = shoppingList(
      [
        { productId: 7, fragranceId: 3, qty: 10 },
        { productId: 7, fragranceId: 3, qty: 2 },
        { productId: 99, fragranceId: null, qty: 1 },
      ],
      [candela],
      recipe,
      items,
    );
    // 12 candele: cera 2160 g (ho 1000 → 1160 → 1 scatola da 5000), bicchieri 12 (ho 3 → 9 → 1 da 12),
    // lavanda 222 g (ho 100 → 122 → 2 da 100)
    expect(
      list.groups.map((g) => [
        g.supplier,
        g.rows.map((r) => [r.item.name, r.missing, r.packs]),
        g.totalCents,
      ]),
    ).toEqual([
      [
        "Candele Srl",
        [
          ["Cera", 1160, 1],
          ["Lavanda", 122, 2],
        ],
        4000 + 1200,
      ],
      ["Vetri", [["Bicchiere", 9, 1]], 1200],
    ]);
    expect(list.totalCents).toBe(6400);
    expect(list.enough).toEqual([]);
    expect(list.errors).toEqual([
      "Una riga del piano usa una formula che non esiste più: ignorata.",
    ]);
  });

  it("voci sufficienti e giacenza negativa contata come zero", () => {
    const list = shoppingList(
      [{ productId: 7, fragranceId: 3, qty: 1 }],
      [candela],
      recipe,
      items.map((i) => (i.id === 2 ? { ...i, stock_qty: -2 } : i)),
    );
    expect(list.enough.map((r) => r.item.name)).toEqual(["Cera", "Lavanda"]);
    expect(list.groups[0].rows[0]).toMatchObject({ need: 1, stock: -2, missing: 1, packs: 1 });
  });
});

describe("moduli dei movimenti", () => {
  it("arrivo in confezioni o in unità, con la virgola", () => {
    expect(
      parseArrivalInput({ amount: "2,5", mode: "packs", note: "" }, { pack_qty: 500 }),
    ).toEqual({ ok: true, value: { delta: 1250, note: null } });
    expect(
      parseArrivalInput({ amount: "300", mode: "units", note: "DDT 12" }, { pack_qty: 500 }),
    ).toEqual({ ok: true, value: { delta: 300, note: "DDT 12" } });
    expect(parseArrivalInput({ amount: "0", mode: "units", note: "" }, { pack_qty: 1 }).ok).toBe(
      false,
    );
  });

  it("conteggio: zero ammesso, negativo no", () => {
    expect(parseCountInput({ counted: "0", note: "" })).toEqual({
      ok: true,
      value: { counted: 0, note: null },
    });
    expect(parseCountInput({ counted: "1250,5", note: "" })).toMatchObject({
      ok: true,
      value: { counted: 1250.5 },
    });
    expect(parseCountInput({ counted: "-3", note: "" }).ok).toBe(false);
  });

  it("usato per altro: quantità positiva", () => {
    expect(parseUseInput({ amount: "200", note: "Regalo" })).toEqual({
      ok: true,
      value: { amount: 200, note: "Regalo" },
    });
    expect(parseUseInput({ amount: "0", note: "" }).ok).toBe(false);
  });

  it("produzione: pezzi interi da 1 a 10000", () => {
    expect(parseProductionInput({ productId: 7, fragranceId: "3", qty: "12" })).toEqual({
      ok: true,
      value: { productId: 7, fragranceId: 3, qty: 12 },
    });
    expect(parseProductionInput({ productId: 7, fragranceId: "", qty: "1" })).toMatchObject({
      ok: true,
      value: { fragranceId: null },
    });
    expect(parseProductionInput({ productId: 7, fragranceId: "", qty: "1,5" }).ok).toBe(false);
  });
});

describe("riga di produzione", () => {
  it("la fragranza resta solo se la formula la usa", () => {
    const palo: RecipeLine[] = [{ product_id: 9, item_id: 2, category: null, qty: 3 }];
    expect(productionLine({ productId: 9, fragranceId: 3, qty: 2 }, palo)).toEqual({
      productId: 9,
      fragranceId: null,
      qty: 2,
    });
    expect(productionLine({ productId: 7, fragranceId: 3, qty: 2 }, recipe)).toEqual({
      productId: 7,
      fragranceId: 3,
      qty: 2,
    });
  });
});
