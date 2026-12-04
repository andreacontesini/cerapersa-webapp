import { describe, expect, it } from "vitest";
import {
  analyzeProduct,
  breakEvenCents,
  forfettarioShare,
  maxDiscountPct,
  lineCostCents,
  parseCostItemInput,
  parseCostProductInput,
  parseCostSettingsInput,
  parsePercent,
  parseQty,
  priceForMarginCents,
  scenario,
  type CostItem,
  type CostProduct,
  type CostSettings,
} from "./costs";

// Valori di esempio, non i costi veri (il repository è pubblico)
const item = (id: number, name: string, unit: CostItem["unit"], qty: number, cents: number) =>
  ({
    id,
    code: null,
    name,
    unit,
    pack_qty: qty,
    pack_price_cents: cents,
    supplier: null,
    url: null,
    note: null,
    updated_at: "2026-01-01T00:00:00Z",
    updated_by: null,
  }) satisfies CostItem;

const product = (id: number, price: number): CostProduct => ({
  id,
  code: null,
  name: "Candela di prova",
  description: null,
  sale_price_cents: price,
  sort: 0,
  updated_at: "2026-01-01T00:00:00Z",
  updated_by: null,
});

const settings: CostSettings = {
  regime: "forfettario",
  coefficient_pct: 50,
  tax_pct: 20,
  contributions_pct: 0,
  target_margin_pct: 60,
  promo_margin_pct: 40,
};

describe("costi di produzione", () => {
  it("costo di una riga dal prezzo della confezione", () => {
    const wax = item(1, "Cera", "g", 1000, 1000); // 1 cent/g
    expect(lineCostCents(wax, 150)).toBe(150);
    const sticks = item(2, "Legno", "stick", 120, 3600); // 30 cent l'uno
    expect(lineCostCents(sticks, 3)).toBe(90);
    expect(lineCostCents(item(3, "Mezzo", "g", 3, 1), 1)).toBe(0); // 0,33 → 0
  });

  it("quota di tasse e contributi nel forfettario", () => {
    expect(forfettarioShare({ coefficient_pct: 50, tax_pct: 20, contributions_pct: 0 })).toBe(0.1);
    // contributi dedotti prima dell'imposta: 0,5 × (0,2 + 0,2 × 0,8) = 0,18
    expect(
      forfettarioShare({ coefficient_pct: 50, tax_pct: 20, contributions_pct: 20 }),
    ).toBeCloseTo(0.18);
  });

  it("guadagno e margine", () => {
    expect(scenario(1000, 300, 0)).toEqual({ taxCents: 0, netCents: 700, marginPct: 70 });
    expect(scenario(1000, 300, 0.1)).toEqual({ taxCents: 100, netCents: 600, marginPct: 60 });
    expect(scenario(1000, 1200, 0).marginPct).toBe(-20);
  });

  it("prezzo per un margine, a passi di 50 centesimi arrotondati in su", () => {
    // costo 4 €, tasse 10%, margine 50% → 4 / 0,4 = 10 €
    expect(priceForMarginCents(400, 0.1, 50)).toBe(1000);
    // 4,10 / 0,4 = 10,25 → 10,50
    expect(priceForMarginCents(410, 0.1, 50)).toBe(1050);
    expect(priceForMarginCents(400, 0.5, 50)).toBeNull();
    expect(breakEvenCents(900, 0.1)).toBe(1000);
  });

  it("sconto massimo fino al prezzo minimo", () => {
    expect(maxDiscountPct(2400, 1350)).toBe(43); // 43,75 → 43
    expect(maxDiscountPct(1000, 1000)).toBe(0);
    expect(maxDiscountPct(900, 1000)).toBe(0);
  });

  it("analisi del prodotto: prezzo consigliato, promozioni e stato", () => {
    const items = [item(1, "Cera", "g", 1000, 1000), item(2, "Vasetto", "pz", 4, 1200)];
    const recipe = [
      { product_id: 7, item_id: 1, qty: 200 },
      { product_id: 7, item_id: 2, qty: 1 },
      { product_id: 8, item_id: 1, qty: 999 },
    ];
    // costo 2 + 3 = 5 €; forfettario: tasse 10% del prezzo
    const ok = analyzeProduct(product(7, 2000), recipe, items, settings);
    expect(ok.costCents).toBe(500);
    expect(ok.lines.map((l) => [l.name, l.costCents, l.sharePct])).toEqual([
      ["Vasetto", 300, 60],
      ["Cera", 200, 40],
    ]);
    expect(ok.biggest?.name).toBe("Vasetto");
    expect(ok.today).toEqual({ taxCents: 0, netCents: 1500, marginPct: 75 });
    expect(ok.forfettario).toEqual({ taxCents: 200, netCents: 1300, marginPct: 65 });
    expect(ok.status).toBe("ok");
    // 5 / (1 − 0,1 − 0,6) = 16,67 → 17 €
    expect(ok.recommendedCents).toBe(1700);
    // 5 / (1 − 0,1 − 0,4) = 10 €, cioè il 50% in meno di 20 €
    expect(ok.promoFloorCents).toBe(1000);
    expect(ok.maxDiscountPct).toBe(50);

    expect(analyzeProduct(product(7, 1200), recipe, items, settings).status).toBe("low");
    const tooLow = analyzeProduct(product(7, 900), recipe, items, settings);
    expect(tooLow.status).toBe("too-low");
    expect(tooLow.maxDiscountPct).toBe(0);

    // senza P.IVA come regime scelto: niente tasse
    const privato = analyzeProduct(product(7, 900), recipe, items, {
      ...settings,
      regime: "privato",
    });
    expect(privato.current).toEqual(privato.today);
    expect(privato.status).toBe("low"); // 44,4%
    expect(privato.recommendedCents).toBe(1250); // 5 / 0,4
    expect(privato.promoFloorCents).toBe(850); // 5 / 0,6 = 8,33 → 8,50
  });

  it("legge quantità e percentuali scritte a mano", () => {
    expect(parseQty("182,26")).toBe(182.26);
    expect(parseQty(" 3 ")).toBe(3);
    expect(parseQty("0")).toBeNull();
    expect(parseQty("-1")).toBeNull();
    expect(parseQty("1,23456")).toBeNull();
    expect(parsePercent("67", 1, 100)).toBe(67);
    expect(parsePercent("15,5 %", 0, 100)).toBe(15.5);
    expect(parsePercent("101", 0, 100)).toBeNull();
    expect(parsePercent("", 0, 100)).toBeNull();
  });

  it("valida la voce di costo", () => {
    expect(
      parseCostItemInput({
        name: " Legno ",
        unit: "stick",
        packQty: "120",
        packPrice: "36,00",
        supplier: "",
        url: "https://esempio.it/x",
        note: " ",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Legno",
        unit: "stick",
        packQty: 120,
        packPriceCents: 3600,
        supplier: null,
        url: "https://esempio.it/x",
        note: null,
      },
    });
    const base = { name: "X", unit: "g", packQty: "1", packPrice: "1" };
    expect(parseCostItemInput({ ...base, name: "" }).ok).toBe(false);
    expect(parseCostItemInput({ ...base, unit: "kg" }).ok).toBe(false);
    expect(parseCostItemInput({ ...base, packQty: "0" }).ok).toBe(false);
    expect(parseCostItemInput({ ...base, packPrice: "abc" }).ok).toBe(false);
    expect(parseCostItemInput({ ...base, url: "esempio.it" }).ok).toBe(false);
  });

  it("valida prezzo e ricetta del prodotto", () => {
    const head = { name: " Candela mini ", description: "" };
    expect(
      parseCostProductInput({
        ...head,
        price: "18",
        lines: [
          { itemId: 1, qty: "150,5" },
          { itemId: 2, qty: "" }, // tolta
        ],
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Candela mini",
        description: null,
        salePriceCents: 1800,
        lines: [{ itemId: 1, qty: 150.5 }],
      },
    });
    const line = [{ itemId: 1, qty: "1" }];
    expect(parseCostProductInput({ ...head, name: " ", price: "5", lines: line }).ok).toBe(false);
    expect(parseCostProductInput({ ...head, price: "0", lines: line }).ok).toBe(false);
    expect(parseCostProductInput({ ...head, price: "5", lines: [{ itemId: 1, qty: "" }] }).ok).toBe(
      false,
    );
    expect(
      parseCostProductInput({
        ...head,
        price: "5",
        lines: [
          { itemId: 1, qty: "1" },
          { itemId: 1, qty: "2" },
        ],
      }).ok,
    ).toBe(false);
  });

  it("valida le impostazioni", () => {
    expect(
      parseCostSettingsInput({
        regime: "forfettario",
        coefficient: "67",
        tax: "5",
        contributions: "0",
        targetMargin: "70",
        promoMargin: "50",
      }),
    ).toEqual({
      ok: true,
      value: {
        regime: "forfettario",
        coefficient_pct: 67,
        tax_pct: 5,
        contributions_pct: 0,
        target_margin_pct: 70,
        promo_margin_pct: 50,
      },
    });
    const base = { regime: "privato", coefficient: "67", tax: "15", contributions: "0" };
    const margins = { targetMargin: "70", promoMargin: "50" };
    expect(parseCostSettingsInput({ ...base, ...margins, targetMargin: "99" }).ok).toBe(false);
    expect(parseCostSettingsInput({ ...base, ...margins, promoMargin: "80" }).ok).toBe(false);
    expect(parseCostSettingsInput({ ...base, ...margins, regime: "ordinario" }).ok).toBe(false);
  });
});
