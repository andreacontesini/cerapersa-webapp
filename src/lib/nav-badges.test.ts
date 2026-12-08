import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import { navBadges } from "./nav-badges";

describe("pallini del menu", () => {
  it("nessun avviso: nessun pallino", async () => {
    expect(await navBadges(createTestDb(), null)).toEqual({
      "/": false,
      "/eventi": false,
      "/statistiche": false,
      "/prenotazioni": false,
    });
  });

  it("Cassa con avvisi da gestire dell'evento attivo, Statistiche con vendite in attesa", async () => {
    const db = createTestDb();
    db.raw.exec(`
      INSERT INTO online_alerts (order_id, order_number, product_id, product_name, qty, kind,
        event_id, created_at)
      VALUES (1, '100', 1, 'Ambra', 1, 'set_aside', 'e1', '2026-12-07T10:00:00Z');
      INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
        discount_cents, total_cents, stock_plan, channel, pay_later)
      VALUES ('s1', 'diretta', 'Vendita diretta', '2026-12-07T10:00:00Z', 'paypal', 100, 0, 100,
        '{}', 'diretta', 1);
    `);
    expect(await navBadges(db, "e1")).toMatchObject({ "/": true, "/statistiche": true });
    // Avvisi di un altro evento non contano; la vendita pagata spegne il pallino
    db.raw.exec("UPDATE sales SET paid_at = '2026-12-08T10:00:00Z'");
    expect(await navBadges(db, "e2")).toMatchObject({ "/": false, "/statistiche": false });
  });
});
