import { describe, expect, it } from "vitest";
import { fitsKind, parseFragranceInput, parseGrams } from "./fragrances";

describe("archivio fragranze", () => {
  it("valida il modulo", () => {
    expect(
      parseFragranceInput({
        name: " Lavanda ",
        originalName: "Lavender",
        supplier: "",
        url: "https://esempio.it/x",
        uses: "candele",
        note: "",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Lavanda",
        originalName: "Lavender",
        supplier: null,
        url: "https://esempio.it/x",
        uses: "candele",
        note: null,
      },
    });
    expect(parseFragranceInput({ name: "", uses: "candele" }).ok).toBe(false);
    expect(parseFragranceInput({ name: "X", uses: "boh" }).ok).toBe(false);
    expect(parseFragranceInput({ name: "X", uses: "spray", url: "esempio.it" }).ok).toBe(false);
  });

  it("grammi: zero e virgola validi", () => {
    expect(parseGrams("0")).toBe(0);
    expect(parseGrams("12,5")).toBe(12.5);
    expect(parseGrams(" 240 ")).toBe(240);
    expect(parseGrams("-3")).toBeNull();
    expect(parseGrams("abc")).toBeNull();
    expect(parseGrams("1,2345")).toBeNull();
    expect(parseGrams("")).toBeNull();
  });

  it("uso e tipo del prodotto", () => {
    expect(fitsKind("candele", "candela")).toBe(true);
    expect(fitsKind("candele", "spray")).toBe(false);
    expect(fitsKind("spray", "spray")).toBe(true);
    expect(fitsKind("spray", "candela")).toBe(false);
    expect(fitsKind("entrambi", "candela")).toBe(true);
    expect(fitsKind("spray", "altro")).toBe(true);
  });
});
