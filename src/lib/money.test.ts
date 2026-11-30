import { describe, expect, it } from "vitest";
import { centsToInput, centsToWoo, formatEuro, parseEuroInput, priceToCents } from "./money";

describe("importi in centesimi", () => {
  it("converte i prezzi di WooCommerce senza errori di arrotondamento", () => {
    expect(priceToCents("18")).toBe(1800);
    expect(priceToCents("18.5")).toBe(1850);
    expect(priceToCents("18.50")).toBe(1850);
    expect(priceToCents("0.1")).toBe(10);
    expect(priceToCents("14.99")).toBe(1499);
    expect(priceToCents(" 24 ")).toBe(2400);
  });
  it("restituisce null per prezzi vuoti o non validi", () => {
    expect(priceToCents("")).toBeNull();
    expect(priceToCents(null)).toBeNull();
    expect(priceToCents("abc")).toBeNull();
    expect(priceToCents("18,50")).toBeNull();
  });
  it("riconverte per WooCommerce", () => {
    expect(centsToWoo(1850)).toBe("18.50");
    expect(centsToWoo(5)).toBe("0.05");
    expect(centsToWoo(2400)).toBe("24.00");
  });
  it("formatta in euro all'italiana", () => {
    expect(formatEuro(1850).replace(/\s/g, " ")).toBe("18,50 €");
  });
});

describe("importi digitati in cassa", () => {
  it("accetta virgola, punto e simbolo dell'euro", () => {
    expect(parseEuroInput("2,50")).toBe(250);
    expect(parseEuroInput("2.5")).toBe(250);
    expect(parseEuroInput("20")).toBe(2000);
    expect(parseEuroInput("€ 3")).toBe(300);
    expect(parseEuroInput(" 0,05 ")).toBe(5);
  });
  it("rifiuta valori vuoti o non validi", () => {
    expect(parseEuroInput("")).toBeNull();
    expect(parseEuroInput("abc")).toBeNull();
    expect(parseEuroInput("2,555")).toBeNull();
    expect(parseEuroInput("-2")).toBeNull();
  });
  it("riconverte per i campi", () => {
    expect(centsToInput(250)).toBe("2,50");
    expect(centsToInput(2000)).toBe("20,00");
  });
});
