import { describe, expect, it } from "vitest";
import { centsToWoo, formatEuro, priceToCents } from "./money";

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
