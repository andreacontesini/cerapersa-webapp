import { describe, expect, it } from "vitest";
import type { PosProduct } from "./catalog";
import { planSale, stockPlanToEventUpdates, stockPlanToWooUpdates, type SaleInput } from "./sale";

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
  eventStock: 3,
  homeStock: 2,
  stockMismatch: false,
  isTestProduct: false,
  ...over,
});
const products = [
  pos({ id: 1, name: "Ambra", priceCents: 2400, stockTotal: 5, eventStock: 3 }),
  pos({
    id: 964,
    name: "Palo Santo",
    priceCents: 500,
    manageStock: false,
    stockTotal: null,
    eventStock: null,
  }),
  pos({
    id: 965,
    name: "Palo contato",
    priceCents: 500,
    manageStock: false,
    stockTotal: null,
    eventStock: 4,
  }),
];
const input = (over: Partial<SaleInput> = {}): SaleInput => ({
  saleId: "6f1c2a52-6a3f-4c41-9d0f-2b8f5b3c9a10",
  channel: "mercatino",
  eventId: "e1",
  payment: "contanti",
  payLater: false,
  customerEmail: "",
  customerFirstName: "",
  customerLastName: "",
  cashReceivedCents: null,
  expectedTotalCents: 5300,
  lines: [
    { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 2, discount: null },
    { productId: 964, name: "Palo Santo", unitPriceCents: 500, qty: 1, discount: null },
  ],
  ...over,
});

describe("preparazione della vendita", () => {
  it("calcola righe, sconti e totali in centesimi", () => {
    const plan = planSale(
      input({
        expectedTotalCents: 4820,
        lines: [
          {
            productId: 1,
            name: "Ambra",
            unitPriceCents: 2400,
            qty: 2,
            discount: { type: "percent", percent: 10 },
          },
          { productId: 964, name: "Palo Santo", unitPriceCents: 500, qty: 1, discount: null },
        ],
      }),
      products,
    );
    expect(plan.errors).toEqual([]);
    expect(plan).toMatchObject({ subtotalCents: 5300, discountCents: 480, totalCents: 4820 });
    expect(plan.lines[0]).toMatchObject({
      discountType: "percent",
      discountValue: 10,
      discountCents: 480,
      totalCents: 4320,
      manageStock: true,
      counted: true,
    });
    expect(plan.lines[1]).toMatchObject({
      discountType: null,
      totalCents: 500,
      manageStock: false,
      counted: false,
    });
  });

  it("calcola i valori finali: giacenza WooCommerce e pezzi al banco", () => {
    const plan = planSale(
      input({
        expectedTotalCents: 6300,
        lines: [
          { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 2, discount: null },
          { productId: 964, name: "Palo Santo", unitPriceCents: 500, qty: 1, discount: null },
          { productId: 965, name: "Palo contato", unitPriceCents: 500, qty: 2, discount: null },
        ],
      }),
      products,
    );
    expect(plan.errors).toEqual([]);
    expect(plan.stockPlan).toEqual({ "1": { stock: 3, event: 1 }, "965": { event: 2 } });
    // WooCommerce: solo la giacenza totale dei prodotti gestiti; pezzi al banco su D1
    expect(stockPlanToWooUpdates(plan.stockPlan)).toEqual([{ id: 1, stock_quantity: 3 }]);
    expect(stockPlanToEventUpdates(plan.stockPlan)).toEqual([
      { id: 1, qty: 1 },
      { id: 965, qty: 2 },
    ]);
  });

  it("si ferma se il prezzo è cambiato", () => {
    const plan = planSale(input(), [pos({ id: 1, priceCents: 2600 }), products[1]]);
    expect(plan.errors.join()).toMatch(/prezzo di Ambra è cambiato/);
  });

  it("si ferma se al banco o su WooCommerce non ci sono abbastanza pezzi", () => {
    expect(planSale(input(), [pos({ id: 1, eventStock: 1 }), products[1]]).errors.join()).toMatch(
      /ne restano 1/,
    );
    expect(planSale(input(), [pos({ id: 1, eventStock: 0 }), products[1]]).errors.join()).toMatch(
      /finito al banco/,
    );
    expect(
      planSale(input(), [pos({ id: 1, stockTotal: 1, eventStock: 3 }), products[1]]).errors.join(),
    ).toMatch(/giacenza totale è 1/);
  });

  it("si ferma se il totale non coincide con quello mostrato in cassa", () => {
    expect(planSale(input({ expectedTotalCents: 5000 }), products).errors.join()).toMatch(
      /totale è cambiato/,
    );
  });

  it("si ferma per prodotti spariti o righe doppie", () => {
    const plan = planSale(
      input({
        lines: [
          { productId: 99, name: "Sparito", unitPriceCents: 100, qty: 1, discount: null },
          { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null },
          { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null },
        ],
      }),
      products,
    );
    expect(plan.errors.join()).toMatch(/Sparito non è più disponibile/);
    expect(plan.errors.join()).toMatch(/due volte/);
  });

  it("normalizza l'email e rifiuta quelle non valide", () => {
    expect(planSale(input({ customerEmail: " Giulia@Gmail.com " }), products).email).toBe(
      "giulia@gmail.com",
    );
    expect(planSale(input({ customerEmail: "" }), products).email).toBeNull();
    expect(planSale(input({ customerEmail: "giulia@" }), products).errors.join()).toMatch(/email/);
  });
});
