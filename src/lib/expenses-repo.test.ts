import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  addExpense,
  eventBalance,
  listExpenses,
  parseExpenseInput,
  removeExpense,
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
        { status: "completed", payment: "contanti", total_cents: 4800 },
        { status: "completed", payment: "sumup", total_cents: 2400 },
        { status: "cancelled", payment: "contanti", total_cents: 9900 },
      ],
      [{ amount_cents: 5000 }, { amount_cents: 3550 }],
    );
    expect(b).toEqual({
      salesCount: 2,
      cancelledCount: 1,
      cash: 4800,
      sumup: 2400,
      income: 7200,
      spent: 8550,
      net: -1350,
    });
  });
});
