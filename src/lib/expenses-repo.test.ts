import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  addExpense,
  eventBalance,
  expenseCoverage,
  FUEL_CENTS_PER_KM,
  fuelCostCents,
  fuelExpenseLabel,
  getEventGoal,
  giftsGiven,
  listExpenses,
  parseExpenseInput,
  parseKm,
  removeExpense,
  productsSold,
} from "./expenses-repo";

describe("spese dell'evento", () => {
  it("valida descrizione e importo", () => {
    expect(parseExpenseInput({ label: " Benzina ", amount: "35,50" })).toEqual({
      ok: true,
      value: { label: "Benzina", amountCents: 3550 },
    });
    expect(parseExpenseInput({ label: "", amount: "10" }).ok).toBe(false);
    expect(parseExpenseInput({ label: "Benzina", amount: "0" }).ok).toBe(false);
    expect(parseExpenseInput({ label: "Benzina", amount: "abc" }).ok).toBe(false);
  });

  it("si aggiungono e si tolgono per evento", async () => {
    const db = createTestDb();
    await addExpense(db, { eventId: "e1", label: "Costo evento", amountCents: 5000 });
    await addExpense(db, { eventId: "e1", label: "Benzina", amountCents: 3550 });
    await addExpense(db, { eventId: "e2", label: "Altro", amountCents: 100 });
    const list = await listExpenses(db, "e1");
    expect(list.map((e) => [e.label, e.amount_cents])).toEqual([
      ["Costo evento", 5000],
      ["Benzina", 3550],
    ]);
    await removeExpense(db, list[0].id, "e2"); // evento sbagliato: non toglie nulla
    expect(await listExpenses(db, "e1")).toHaveLength(2);
    await removeExpense(db, list[0].id, "e1");
    expect(await listExpenses(db, "e1")).toHaveLength(1);
  });

  it("calcola il bilancio: incassi senza le vendite annullate, meno le spese", () => {
    const b = eventBalance(
      [
        { status: "completed", payment: "contanti", total_cents: 4800, discount_cents: 480 },
        { status: "completed", payment: "sumup", total_cents: 2400, discount_cents: 0 },
        { status: "cancelled", payment: "contanti", total_cents: 9900, discount_cents: 100 },
      ],
      [{ amount_cents: 5000 }, { amount_cents: 3550 }],
    );
    expect(b).toEqual({
      salesCount: 2,
      cancelledCount: 1,
      discounts: 480,
      average: 3600,
      cash: 4800,
      sumup: 2400,
      paypal: 0,
      income: 7200,
      spent: 8550,
      net: -1350,
    });
  });
});

describe("pezzi venduti per prodotto", () => {
  it("somma quantità e incasso delle vendite non annullate, dal più venduto", () => {
    const line = (product_id: number, name: string, qty: number, total_cents: number) => ({
      product_id,
      name,
      qty,
      total_cents,
    });
    const list = productsSold([
      {
        sale: { status: "completed" },
        lines: [line(1, "Ambra", 2, 4320), line(964, "Palo Santo", 1, 500)],
      },
      { sale: { status: "completed" }, lines: [line(1, "Ambra", 1, 2400)] },
      { sale: { status: "cancelled" }, lines: [line(964, "Palo Santo", 5, 2500)] },
    ]);
    expect(list).toEqual([
      { productId: 1, name: "Ambra", qty: 3, totalCents: 6720 },
      { productId: 964, name: "Palo Santo", qty: 1, totalCents: 500 },
    ]);
  });
});

describe("omaggi nel riepilogo", () => {
  const gl = (
    qty: number,
    value: number | null,
    cents: number,
    type: string | null = "percent",
  ) => ({
    qty,
    discount_type: type,
    discount_value: value,
    discount_cents: cents,
  });
  it("conta pezzi e valore degli omaggi delle sole vendite valide", () => {
    expect(
      giftsGiven([
        {
          sale: { status: "completed" },
          lines: [gl(2, 100, 2400), gl(1, 10, 120), gl(1, null, 0, null)],
        },
        { sale: { status: "cancelled" }, lines: [gl(5, 100, 5000)] },
      ]),
    ).toEqual({ pieces: 2, valueCents: 2400 });
  });
  it("le vendite di soli omaggi non abbassano lo scontrino medio", () => {
    const b = eventBalance(
      [
        { status: "completed", payment: "contanti", total_cents: 3000, discount_cents: 0 },
        { status: "completed", payment: "contanti", total_cents: 0, discount_cents: 1200 },
      ],
      [],
    );
    expect(b.salesCount).toBe(2);
    expect(b.average).toBe(3000);
  });
});

describe("obiettivo: coprire le spese", () => {
  it("niente barra senza spese", () => {
    expect(expenseCoverage(5000, 0)).toBeNull();
  });
  it("quanto manca, poi quanto si guadagna", () => {
    expect(expenseCoverage(4500, 8000)).toEqual({
      percent: 56,
      covered: false,
      missing: 3500,
      profit: 0,
    });
    expect(expenseCoverage(8000, 8000)).toMatchObject({ percent: 100, covered: true, missing: 0 });
    expect(expenseCoverage(9550, 8000)).toEqual({
      percent: 100,
      covered: true,
      missing: 0,
      profit: 1550,
    });
  });
  it("legge incassato (senza annullate) e spese dell'evento", async () => {
    const db = createTestDb();
    expect(await getEventGoal(db, "e1")).toEqual({ income: 0, spent: 0 });
    await addExpense(db, { eventId: "e1", label: "Costo evento", amountCents: 5000 });
    await addExpense(db, { eventId: "e2", label: "Altro", amountCents: 999 });
    const insert = db.raw.prepare(
      `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
         discount_cents, total_cents, stock_plan, status)
       VALUES (?, ?, 'x', '2026-12-06T10:00:00Z', 'contanti', ?, 0, ?, '{}', ?)`,
    );
    insert.run("a", "e1", 2400, 2400, "completed");
    insert.run("b", "e1", 1000, 1000, "cancelled");
    insert.run("c", "e2", 700, 700, "completed");
    expect(await getEventGoal(db, "e1")).toEqual({ income: 2400, spent: 5000 });
  });
});

describe("benzina dai km", () => {
  it("legge i km scritti a mano", () => {
    expect(parseKm("120")).toBe(120);
    expect(parseKm(" 85,5 ")).toBe(86);
    expect(parseKm("0")).toBeNull();
    expect(parseKm("")).toBeNull();
    expect(parseKm("abc")).toBeNull();
    expect(parseKm("-10")).toBeNull();
  });

  it("stima la benzina all'euro con la media ACI", () => {
    expect(FUEL_CENTS_PER_KM).toBe(11);
    expect(fuelCostCents(120)).toBe(1300); // 13,20 € → 13 €
    expect(fuelCostCents(250)).toBe(2800); // 27,50 € → 28 €
    expect(fuelCostCents(3)).toBe(100); // mai sotto 1 €
  });

  it("scrive i km nella descrizione", () => {
    expect(fuelExpenseLabel(120)).toBe("Benzina (120 km)");
    expect(parseExpenseInput({ label: fuelExpenseLabel(120), amount: "13,00" }).ok).toBe(true);
  });
});
