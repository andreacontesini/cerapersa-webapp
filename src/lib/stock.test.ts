import { describe, expect, it } from "vitest";
import {
  fitsKind,
  formatAmount,
  parseFormulaInput,
  parsePieces,
  parseQty,
  parseStock,
  parseStockItemInput,
  piecesLabel,
  qtyToInput,
} from "./stock";

describe("magazzino: letture e testi", () => {
  it("quantità, giacenza e pezzi scritti a mano", () => {
    expect(parseQty("12,5")).toBe(12.5);
    expect(parseQty(" 3 ")).toBe(3);
    expect(parseQty("0")).toBeNull();
    expect(parseQty("-3")).toBeNull();
    expect(parseQty("1,2345")).toBeNull();
    expect(parseQty(undefined)).toBeNull();
    expect(parseStock("0")).toBe(0);
    expect(parseStock("240,125")).toBe(240.125);
    expect(parseStock("abc")).toBeNull();
    expect(parsePieces("6")).toBe(6);
    expect(parsePieces("1,5")).toBeNull();
    expect(parsePieces("0")).toBeNull();
    expect(parsePieces("10000")).toBeNull();
    expect(parsePieces(9999)).toBe(9999);
  });

  it("testi e formati", () => {
    expect(qtyToInput(182.26)).toBe("182,26");
    expect(formatAmount(1094, "g")).toBe("1094 g");
    expect(formatAmount(12.5, "ml")).toBe("12,5 ml");
    expect(piecesLabel("candela", 1)).toBe("1 candela");
    expect(piecesLabel("candela", 12)).toBe("12 candele");
    expect(piecesLabel("spray", 3)).toBe("3 spray");
  });

  it("uso per tipo di produzione", () => {
    expect(fitsKind("candele", "candela")).toBe(true);
    expect(fitsKind("candele", "spray")).toBe(false);
    expect(fitsKind("spray", "spray")).toBe(true);
    expect(fitsKind("entrambi", "candela")).toBe(true);
  });

  it("modulo dell'elemento: fornitore e link solo per le fragranze", () => {
    const base = {
      name: " Ambra ",
      category: "fragranze",
      unit: "g",
      uses: "candele",
      originalName: "Ambre Gris",
      supplier: "Fornitore",
      url: "https://esempio.it/a",
      note: " ",
    };
    expect(parseStockItemInput(base)).toEqual({
      ok: true,
      value: {
        name: "Ambra",
        category: "fragranze",
        unit: "g",
        uses: "candele",
        originalName: "Ambre Gris",
        supplier: "Fornitore",
        url: "https://esempio.it/a",
        note: null,
      },
    });
    expect(parseStockItemInput({ ...base, category: "accessori", unit: "pz" })).toMatchObject({
      ok: true,
      value: { originalName: null, supplier: null, url: null },
    });
    expect(parseStockItemInput({ ...base, unit: "kg" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, category: "packaging" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, uses: "tutto" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, url: "esempio.it" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, name: "" }).ok).toBe(false);
  });

  it("formula: fragranza obbligatoria, righe vuote ignorate, doppioni rifiutati", () => {
    expect(
      parseFormulaInput({
        fragranceQty: "16,4",
        lines: [
          { itemId: 1, qty: "182,26" },
          { itemId: 2, qty: "" },
        ],
      }),
    ).toEqual({ ok: true, value: { fragranceQty: 16.4, lines: [{ itemId: 1, qty: 182.26 }] } });
    expect(parseFormulaInput({ fragranceQty: "", lines: [] }).ok).toBe(false);
    expect(
      parseFormulaInput({
        fragranceQty: "1",
        lines: [
          { itemId: 1, qty: "1" },
          { itemId: 1, qty: "2" },
        ],
      }),
    ).toEqual({ ok: false, error: "La stessa voce compare due volte nella formula." });
    expect(parseFormulaInput({ fragranceQty: "1", lines: [{ itemId: "x", qty: "1" }] }).ok).toBe(
      false,
    );
  });
});

describe("revisione finale", () => {
  it("una fragranza si salva sempre in grammi", () => {
    const r = parseStockItemInput({
      name: "Nuova",
      category: "fragranze",
      unit: "pz",
      uses: "candele",
    });
    expect(r).toMatchObject({ ok: true, value: { unit: "g" } });
  });

  it("il punto con tre cifre (migliaia all'italiana) è rifiutato", () => {
    expect(parseQty("1.000")).toBeNull();
    expect(parseStock("2.500")).toBeNull();
    expect(parseQty("12.5")).toBe(12.5);
    expect(parseQty("1,000")).toBe(1);
  });
});
