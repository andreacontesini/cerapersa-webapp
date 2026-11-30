import { describe, expect, it } from "vitest";
import type { PosProduct } from "./catalog";
import { clampLoad, closeTargets, loadSummary, planLoad, remainingAtEvent } from "./load";
import type { WooProduct } from "./woo/types";

const pos = (over: Partial<PosProduct>): PosProduct => ({
  id: 1,
  name: "Ambra",
  categories: [],
  priceCents: 2400,
  regularPriceCents: 2400,
  onSale: false,
  imageUrl: null,
  manageStock: true,
  stockTotal: 5,
  eventStock: 0,
  homeStock: 5,
  stockMismatch: false,
  isTestProduct: false,
  ...over,
});
const all = () => true;

describe("valori digitati nel carico", () => {
  it("restano interi tra 0 e il totale", () => {
    expect(clampLoad(3, 5)).toBe(3);
    expect(clampLoad(9, 5)).toBe(5);
    expect(clampLoad(-2, 5)).toBe(0);
    expect(clampLoad(2.7, 5)).toBe(2);
    expect(clampLoad(NaN, 5)).toBe(0);
    expect(clampLoad(3, -1)).toBe(0);
    expect(clampLoad(3, null)).toBe(0);
  });
});

describe("salvataggio del carico", () => {
  const current = [
    pos({ id: 1, name: "Ambra", stockTotal: 5, eventStock: 2 }),
    pos({ id: 2, name: "Miele", stockTotal: 1, eventStock: 0 }),
    pos({ id: 964, name: "Palo Santo", manageStock: false, stockTotal: null, eventStock: null }),
  ];

  it("salva solo le righe cambiate", () => {
    const plan = planLoad(
      [
        { id: 1, eventStock: 3, expectedTotal: 5 },
        { id: 2, eventStock: 0, expectedTotal: 1 },
      ],
      current,
      all,
    );
    expect(plan).toEqual({ updates: [{ id: 1, eventStock: 3 }], conflicts: [], errors: [] });
  });

  it("segnala un totale cambiato nel frattempo (es. ordine online)", () => {
    const plan = planLoad([{ id: 1, eventStock: 5, expectedTotal: 6 }], current, all);
    expect(plan.updates).toEqual([]);
    expect(plan.conflicts).toEqual([{ id: 1, name: "Ambra", expectedTotal: 6, currentTotal: 5 }]);
  });

  it("rifiuta quantità oltre il totale, negative o non intere", () => {
    const plan = planLoad(
      [
        { id: 1, eventStock: 6, expectedTotal: 5 },
        { id: 2, eventStock: -1, expectedTotal: 1 },
        { id: 2, eventStock: 0.5, expectedTotal: 1 },
      ],
      current,
      all,
    );
    expect(plan.updates).toEqual([]);
    expect(plan.errors).toHaveLength(3);
    expect(plan.errors[0]).toContain("il totale è 5");
  });

  it("rifiuta prodotti sconosciuti, senza giacenza gestita o non modificabili", () => {
    const plan = planLoad(
      [
        { id: 99, eventStock: 1, expectedTotal: 1 },
        { id: 964, eventStock: 1, expectedTotal: null },
        { id: 1, eventStock: 4, expectedTotal: 5 },
      ],
      current,
      (id) => id !== 1,
    );
    expect(plan.updates).toEqual([]);
    expect(plan.errors).toHaveLength(3);
    expect(plan.errors[2]).toContain("modalità test");
  });
});

describe("chiusura dell'evento", () => {
  it("elenca cosa riportare a casa", () => {
    const list = remainingAtEvent([
      pos({ id: 1, eventStock: 2 }),
      pos({ id: 2, eventStock: 0 }),
      pos({ id: 3, manageStock: false, eventStock: null }),
    ]);
    expect(list.map((p) => p.id)).toEqual([1]);
  });

  it("ripulisce tutti i prodotti con dati dell'evento, rispettando la modalità test", () => {
    const woo = (id: number, meta: WooProduct["meta_data"]) =>
      ({ id, meta_data: meta }) as WooProduct;
    const products = [
      woo(1, [{ key: "_cp_event_stock", value: "2" }]),
      woo(2, [{ key: "_cp_event", value: { id: "e", name: "Fiera", date: "2026-12-08" } }]),
      woo(3, [{ key: "_cp_event_stock", value: "0" }]),
      woo(4, []),
    ];
    expect(closeTargets(products, all)).toEqual([1, 2]);
    expect(closeTargets(products, (id) => id === 2)).toEqual([2]);
  });
});

describe("riepilogo del carico", () => {
  it("conta pezzi e prodotti", () => {
    expect(loadSummary({ 1: 3, 2: 0, 3: 2 })).toEqual({ pieces: 5, products: 2 });
  });
});
