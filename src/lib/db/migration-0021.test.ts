import { describe, expect, it } from "vitest";
import { createTestDb } from "./sqlite-test";

// Migrazione 0021: la tabella sales si ricostruisce per accettare PayPal e il canale.
describe("migrazione 0021 (vendite dirette e PayPal)", () => {
  it("tiene vendite, numeri e righe; poi accetta paypal e diretta", () => {
    const db = createTestDb({ before: "0021" });
    const insert = db.raw.prepare(
      `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
         discount_cents, total_cents, stock_plan, status, customer_email, created_by)
       VALUES (?, 'e1', 'Mercatino', '2026-05-01T10:00:00Z', ?, 1000, 0, 1000, '{}', ?, ?, 1)`,
    );
    insert.run("a", "contanti", "completed", "x@esempio.it");
    insert.run("b", "sumup", "cancelled", null);
    db.raw
      .prepare(
        `INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents,
           discount_cents, total_cents, manage_stock, counted)
         VALUES ('a', 10, 'Candela', 1, 1000, 0, 1000, 1, 1)`,
      )
      .run();

    db.migrateRest();

    const rows = db.raw
      .prepare(
        "SELECT number, id, payment, status, channel, customer_email FROM sales ORDER BY number",
      )
      .all();
    expect(rows).toEqual([
      {
        number: 1,
        id: "a",
        payment: "contanti",
        status: "completed",
        channel: "mercatino",
        customer_email: "x@esempio.it",
      },
      {
        number: 2,
        id: "b",
        payment: "sumup",
        status: "cancelled",
        channel: "mercatino",
        customer_email: null,
      },
    ]);
    expect(db.raw.prepare("SELECT sale_id, qty FROM sale_lines").all()).toEqual([
      { sale_id: "a", qty: 1 },
    ]);

    db.raw
      .prepare(
        `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
           discount_cents, total_cents, stock_plan, channel)
         VALUES ('c', 'diretta', 'Vendita diretta', '2026-06-01T10:00:00Z', 'paypal', 500, 0, 500, '{}', 'diretta')`,
      )
      .run();
    expect(db.raw.prepare("SELECT number FROM sales WHERE id = 'c'").get()).toEqual({ number: 3 });
    expect(() =>
      db.raw
        .prepare(
          `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
             discount_cents, total_cents, stock_plan)
           VALUES ('d', 'e1', 'X', '2026-06-01', 'bitcoin', 1, 0, 1, '{}')`,
        )
        .run(),
    ).toThrow();
    // il vincolo delle righe punta ancora alla tabella sales
    expect(() =>
      db.raw
        .prepare(
          `INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents,
             discount_cents, total_cents, manage_stock, counted)
           VALUES ('inesistente', 1, 'X', 1, 1, 0, 1, 0, 0)`,
        )
        .run(),
    ).toThrow();
  });
});
