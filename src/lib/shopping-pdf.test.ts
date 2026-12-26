import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import type { StockItem } from "./stock";
import type { StockData } from "./stock-production";
import { shoppingPdfData } from "./shopping-pdf-data";
import { renderShoppingPdf } from "./shopping-pdf";

// Valori di esempio, non dati veri
const item = (
  id: number,
  name: string,
  category: StockItem["category"],
  unit: StockItem["unit"],
  uses: StockItem["uses"],
  stock: number,
  extra: Partial<StockItem> = {},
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
  ...extra,
});

const d: StockData = {
  items: [
    item(1, "Cera", "ingredienti", "g", "candele", 5000),
    item(2, "Bicchiere", "accessori", "pz", "candele", 4, { supplier: "Vetri Srl" }),
    item(3, "Alcool 96°", "ingredienti", "ml", "spray", 1000),
    item(10, "Lavanda", "fragranze", "g", "candele", 50, {
      original_name: "Lavender",
      url: "https://esempio.it/lavanda-" + "x".repeat(120),
    }),
    item(12, "Bosco 🌲", "fragranze", "g", "entrambi", 98.4),
  ],
  formula: [
    { id: 1, kind: "candela", item_id: 1, qty: 182.26 },
    { id: 2, kind: "candela", item_id: null, qty: 16.4 },
    { id: 3, kind: "candela", item_id: 2, qty: 1 },
    { id: 4, kind: "spray", item_id: null, qty: 23 },
    { id: 5, kind: "spray", item_id: 3, qty: 152 },
  ],
  plan: [
    { id: 1, kind: "candela", fragrance_id: 10, qty: 6 },
    { id: 2, kind: "candela", fragrance_id: 12, qty: 1 },
    { id: 3, kind: "spray", fragrance_id: 12, qty: 1 },
  ],
};

describe("lista della spesa in PDF", () => {
  it("da produrre con i totali, da comprare solo ciò che manca", () => {
    const p = shoppingPdfData(d, "26 dicembre 2026", "2026-12-26");
    expect(p.produce.map((k) => [k.title, k.totalLabel, k.rows.map((r) => r.pieces)])).toEqual([
      ["Candele", "7 candele", ["1 candela", "6 candele"]],
      ["Spray", "1 spray", ["1 spray"]],
    ]);
    expect(p.buy.map((g) => [g.title, g.items.map((i) => [i.name, i.amount])])).toEqual([
      ["Fragranze", [["Lavanda", "49 g"]]],
      ["Accessori", [["Bicchiere", "3 pz"]]],
    ]);
    expect(p.buy[0].items[0]).toMatchObject({
      detail: "serve 99 g · hai 50 g",
      originalName: "Lavender",
    });
    expect(p.buy[1].items[0].supplier).toBe("Vetri Srl");
    expect(p.enoughCount).toBe(3);
  });

  it("un PDF valido anche con caratteri speciali e molte righe (più pagine)", async () => {
    const one = await renderShoppingPdf(shoppingPdfData(d, "26 dicembre 2026", "2026-12-26"));
    expect(new TextDecoder().decode(one.slice(0, 5))).toBe("%PDF-");
    expect((await PDFDocument.load(one)).getPageCount()).toBe(1);

    const many: StockData = {
      ...d,
      items: [
        ...d.items,
        ...Array.from({ length: 60 }, (_, i) =>
          item(100 + i, `Fragranza ${i}`, "fragranze", "g", "candele", 0),
        ),
      ],
      plan: Array.from({ length: 60 }, (_, i) => ({
        id: 10 + i,
        kind: "candela" as const,
        fragrance_id: 100 + i,
        qty: 2,
      })),
    };
    const long = await renderShoppingPdf(shoppingPdfData(many, "26 dicembre 2026", "2026-12-26"));
    expect((await PDFDocument.load(long)).getPageCount()).toBeGreaterThan(2);
  });

  it("senza nulla da comprare", async () => {
    const p = shoppingPdfData({ ...d, plan: [] }, "26 dicembre 2026", "2026-12-26");
    expect([p.produce, p.buy, p.enoughCount]).toEqual([[], [], 0]);
    expect((await renderShoppingPdf(p)).length).toBeGreaterThan(500);
  });
});
