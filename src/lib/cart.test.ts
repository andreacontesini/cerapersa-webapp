import { describe, expect, it } from "vitest";
import {
  cartTotals,
  changeDue,
  checkoutBlocker,
  lineDiscountCents,
  lineTotal,
  quickCashOptions,
  reconcileCart,
  remainingToAdd,
  validateDiscount,
  type CartLine,
} from "./cart";

const line = (over: Partial<CartLine> = {}): CartLine => ({
  productId: 1,
  name: "Ambra",
  unitPriceCents: 2400,
  qty: 1,
  discount: null,
  ...over,
});

describe("sconti per riga", () => {
  it("in euro, su tutta la riga", () => {
    expect(lineDiscountCents(line({ qty: 2, discount: { type: "amount", cents: 500 } }))).toBe(500);
    expect(lineTotal(line({ qty: 2, discount: { type: "amount", cents: 500 } }))).toBe(4300);
  });

  it("in percentuale, arrotondato al centesimo", () => {
    // 10% di 14,00 = 1,40
    expect(
      lineDiscountCents(line({ unitPriceCents: 1400, discount: { type: "percent", percent: 10 } })),
    ).toBe(140);
    // 15% di 18,99 = 2,8485 → 2,85
    expect(
      lineDiscountCents(line({ unitPriceCents: 1899, discount: { type: "percent", percent: 15 } })),
    ).toBe(285);
    // 33% di 5,00 = 1,65
    expect(
      lineDiscountCents(line({ unitPriceCents: 500, discount: { type: "percent", percent: 33 } })),
    ).toBe(165);
  });

  it("mai sotto zero né oltre il totale della riga", () => {
    expect(lineTotal(line({ discount: { type: "amount", cents: 99999 } }))).toBe(0);
    expect(lineTotal(line({ discount: { type: "percent", percent: 150 } }))).toBe(0);
    expect(lineTotal(line({ discount: { type: "amount", cents: -300 } }))).toBe(2400);
    expect(lineTotal(line({ discount: { type: "percent", percent: -10 } }))).toBe(2400);
  });

  it("validazione degli sconti inseriti", () => {
    expect(validateDiscount({ type: "percent", percent: 10 }, line())).toBeNull();
    expect(validateDiscount({ type: "percent", percent: 0 }, line())).not.toBeNull();
    expect(validateDiscount({ type: "percent", percent: 101 }, line())).not.toBeNull();
    expect(validateDiscount({ type: "percent", percent: 12.5 }, line())).not.toBeNull();
    expect(validateDiscount({ type: "amount", cents: 2400 }, line())).toBeNull();
    expect(validateDiscount({ type: "amount", cents: 2401 }, line())).toMatch(/superare/);
    expect(validateDiscount({ type: "amount", cents: 0 }, line())).not.toBeNull();
  });
});

describe("totali del carrello", () => {
  it("somma righe, sconti e pezzi in centesimi esatti", () => {
    const t = cartTotals([
      line({ qty: 2 }),
      line({
        productId: 2,
        name: "Té Matcha",
        unitPriceCents: 1400,
        discount: { type: "percent", percent: 10 },
      }),
    ]);
    expect(t).toEqual({ subtotal: 6200, discount: 140, total: 6060, pieces: 3 });
  });

  it("nessun errore di virgola mobile", () => {
    const lines = Array.from({ length: 10 }, (_, i) =>
      line({ productId: i, unitPriceCents: 10, qty: 1 }),
    );
    expect(cartTotals(lines).total).toBe(100);
  });
});

describe("contanti e resto", () => {
  it("calcola il resto solo se i contanti bastano", () => {
    expect(changeDue(6060, 10000)).toBe(3940);
    expect(changeDue(6060, 6060)).toBe(0);
    expect(changeDue(6060, 5000)).toBeNull();
    expect(changeDue(6060, null)).toBeNull();
  });

  it("propone le cifre che il cliente potrebbe dare, fino a 100 €", () => {
    // 37,40 → 38, 40, 50, 100
    expect(quickCashOptions(3740)).toEqual([3800, 4000, 5000, 10000]);
    // 81,00 → 85, 90, 100
    expect(quickCashOptions(8100)).toEqual([8500, 9000, 10000]);
    // 18,00 → 20, 50, 100 (18 è l'importo esatto)
    expect(quickCashOptions(1800)).toEqual([2000, 5000, 10000]);
    // 5,00 → 10, 20, 50, 100
    expect(quickCashOptions(500)).toEqual([1000, 2000, 5000, 10000]);
    // 3,20 → 4, 5, 10, 20, 50 (massimo 5 proposte)
    expect(quickCashOptions(320)).toEqual([400, 500, 1000, 2000, 5000]);
  });

  it("niente proposte oltre i 100 €", () => {
    expect(quickCashOptions(10000)).toEqual([]);
    expect(quickCashOptions(12000)).toEqual([]);
  });
});

describe("pezzi disponibili", () => {
  it("non si supera la giacenza al banco", () => {
    expect(remainingToAdd(3, 1)).toBe(2);
    expect(remainingToAdd(3, 3)).toBe(0);
    expect(remainingToAdd(3, 5)).toBe(0);
    expect(remainingToAdd(null, 99)).toBeNull();
  });

  it("allinea il carrello alle giacenze aggiornate", () => {
    const stock = new Map<number, number | null>([
      [1, 1],
      [2, null],
      [3, 0],
    ]);
    const { lines, changed } = reconcileCart(
      [
        line({ productId: 1, qty: 3 }),
        line({ productId: 2, name: "Palo Santo", qty: 5 }),
        line({ productId: 3, name: "Miele", qty: 1 }),
        line({ productId: 4, name: "Sparito", qty: 1 }),
      ],
      stock,
    );
    expect(lines.map((l) => [l.productId, l.qty])).toEqual([
      [1, 1],
      [2, 5],
    ]);
    expect(changed).toEqual(["Ambra", "Miele", "Sparito"]);
  });
});

describe("conferma della vendita", () => {
  const base = {
    lines: [line()],
    payment: "contanti" as const,
    cashReceivedCents: null,
    sumupConfirmed: false,
    online: true,
  };
  it("è possibile con carrello, pagamento e connessione", () => {
    expect(checkoutBlocker(base)).toBeNull();
    expect(checkoutBlocker({ ...base, cashReceivedCents: 5000 })).toBeNull();
  });
  it("è bloccata nei casi non validi", () => {
    expect(checkoutBlocker({ ...base, lines: [] })).toMatch(/vuoto/);
    expect(checkoutBlocker({ ...base, online: false })).toMatch(/connessione/);
    expect(checkoutBlocker({ ...base, payment: null })).toMatch(/metodo/);
    expect(checkoutBlocker({ ...base, cashReceivedCents: 2000 })).toMatch(/non bastano/);
    expect(checkoutBlocker({ ...base, payment: "sumup" })).toMatch(/SumUp/);
    expect(checkoutBlocker({ ...base, payment: "sumup", sumupConfirmed: true })).toBeNull();
  });
});
