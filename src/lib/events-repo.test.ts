import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  backfillEventsFromSales,
  deactivateEvent,
  deleteClosedEvent,
  deletePlannedEvent,
  getEvent,
  insertEvent,
  listEvents,
  setEventStatus,
  syncActiveEvent,
  totalsByEvent,
  updateEventDetails,
} from "./events-repo";

describe("eventi su D1", () => {
  it("si creano in programma, si attivano e si chiudono", async () => {
    const db = createTestDb();
    await insertEvent(db, {
      id: "a",
      name: "Fiera",
      date: "2026-12-20",
      location: "Bergamo",
      status: "planned",
    });
    await insertEvent(db, {
      id: "b",
      name: "Natale",
      date: "2026-12-08",
      location: null,
      status: "planned",
    });
    expect((await listEvents(db)).map((e) => e.id)).toEqual(["b", "a"]); // per data
    await setEventStatus(db, "b", "active");
    expect(await getEvent(db, "b")).toMatchObject({ status: "active" });
    expect((await getEvent(db, "b"))!.activated_at).not.toBeNull();
    await setEventStatus(db, "b", "closed");
    expect((await getEvent(db, "b"))!.closed_at).not.toBeNull();
  });

  it("si modificano e si eliminano solo se in programma", async () => {
    const db = createTestDb();
    await insertEvent(db, {
      id: "a",
      name: "Fiera",
      date: "2026-12-20",
      location: null,
      status: "planned",
    });
    await insertEvent(db, {
      id: "b",
      name: "Natale",
      date: "2026-12-08",
      location: null,
      status: "active",
    });
    await updateEventDetails(db, "a", {
      name: "Fiera di Natale",
      date: "2026-12-21",
      location: "Brescia",
    });
    expect(await getEvent(db, "a")).toMatchObject({ name: "Fiera di Natale", location: "Brescia" });
    await deletePlannedEvent(db, "a");
    await deletePlannedEvent(db, "b");
    expect((await listEvents(db)).map((e) => e.id)).toEqual(["b"]);
  });

  it("allinea l'evento attivo scritto nei prodotti", async () => {
    const db = createTestDb();
    await syncActiveEvent(db, { id: "x", name: "Beauty Garden", date: "2026-11-30" });
    expect(await getEvent(db, "x")).toMatchObject({ status: "active", name: "Beauty Garden" });
    await syncActiveEvent(db, { id: "x", name: "Beauty Garden 2", date: "2026-12-01" });
    expect(await getEvent(db, "x")).toMatchObject({ name: "Beauty Garden 2", date: "2026-12-01" });
  });

  it("calcola incassi e spese per evento (senza vendite annullate)", async () => {
    const db = createTestDb();
    const sale = (id: string, ev: string, total: number, status = "completed") =>
      db.raw
        .prepare(
          `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents, discount_cents, total_cents, stock_plan, status)
           VALUES (?, ?, 'x', '2026-12-08T10:00:00Z', 'contanti', ?, 0, ?, '{}', ?)`,
        )
        .run(id, ev, total, total, status);
    sale("1", "e1", 2400);
    sale("2", "e1", 1800);
    sale("3", "e1", 9900, "cancelled");
    sale("4", "e2", 500);
    db.raw
      .prepare(
        "INSERT INTO event_expenses (event_id, label, amount_cents, created_at) VALUES ('e1', 'Benzina', 3000, 'x')",
      )
      .run();
    const t = await totalsByEvent(db);
    expect(t.get("e1")).toEqual({ income: 4200, spent: 3000, salesCount: 2 });
    expect(t.get("e2")).toEqual({ income: 500, spent: 0, salesCount: 1 });
  });
});

describe("recupero degli eventi chiusi con versioni precedenti", () => {
  it("aggiunge come conclusi gli eventi che hanno vendite ma non sono in elenco", async () => {
    const db = createTestDb();
    db.raw
      .prepare(
        `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents, discount_cents, total_cents, stock_plan)
         VALUES ('s1', 'old', 'Beauty Garden', '2026-11-30T15:00:00Z', 'contanti', 3600, 0, 3600, '{}')`,
      )
      .run();
    await insertEvent(db, {
      id: "new",
      name: "Fiera",
      date: "2026-12-20",
      location: null,
      status: "planned",
    });
    expect(await backfillEventsFromSales(db)).toBe(1);
    expect(await getEvent(db, "old")).toMatchObject({
      name: "Beauty Garden",
      date: "2026-11-30",
      status: "closed",
    });
    expect(await backfillEventsFromSales(db)).toBe(0);
  });
});

describe("eliminazione di un evento dallo storico", () => {
  it("cancella l'evento concluso con vendite, righe, spese e pezzi al banco; gli altri restano", async () => {
    const db = createTestDb();
    await insertEvent(db, {
      id: "old",
      name: "Vecchio",
      date: "2026-11-01",
      location: null,
      status: "closed",
    });
    await insertEvent(db, {
      id: "act",
      name: "Attivo",
      date: "2026-12-01",
      location: null,
      status: "active",
    });
    const sale = (id: string, ev: string) =>
      db.raw
        .prepare(
          `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents, discount_cents, total_cents, stock_plan)
           VALUES (?, ?, 'x', '2026-11-01T10:00:00Z', 'contanti', 100, 0, 100, '{}')`,
        )
        .run(id, ev);
    sale("s1", "old");
    sale("s2", "act");
    db.raw
      .exec(`INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents, discount_cents, total_cents, manage_stock, counted)
      VALUES ('s1', 1, 'Ambra', 1, 100, 0, 100, 1, 1), ('s2', 1, 'Ambra', 1, 100, 0, 100, 1, 1)`);
    db.raw.exec(
      `INSERT INTO event_expenses (event_id, label, amount_cents, created_at) VALUES ('old', 'Benzina', 500, 'x')`,
    );
    db.raw.exec(
      `INSERT INTO event_stock (event_id, product_id, qty, updated_at) VALUES ('old', 1, 2, 'x'), ('act', 1, 3, 'x')`,
    );

    expect(await deleteClosedEvent(db, "act")).toBe(false); // l'evento attivo non si elimina
    expect(await deleteClosedEvent(db, "old")).toBe(true);

    const count = (table: string) =>
      (db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect([
      count("events"),
      count("sales"),
      count("sale_lines"),
      count("event_expenses"),
      count("event_stock"),
    ]).toEqual([1, 1, 1, 0, 1]);
    expect(await getEvent(db, "old")).toBeNull();
    // il recupero automatico non lo ricrea: non ha più vendite
    expect(await backfillEventsFromSales(db)).toBe(0);
  });

  describe("disattivazione dell'evento attivo", () => {
    const setup = async () => {
      const db = createTestDb();
      await insertEvent(db, {
        id: "e",
        name: "Fiera",
        date: "2026-12-20",
        location: null,
        status: "active",
      });
      db.raw.exec(
        `INSERT INTO event_stock (event_id, product_id, qty, updated_at) VALUES ('e', 1, 3, 'x'), ('e', 2, 1, 'x')`,
      );
      db.raw.exec(
        `INSERT INTO event_expenses (event_id, label, amount_cents, created_at) VALUES ('e', 'Plateatico', 4000, 'x')`,
      );
      const sale = (id: string, status: "completed" | "cancelled") =>
        db.raw
          .prepare(
            `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents, discount_cents, total_cents, stock_plan, status)
             VALUES (?, 'e', 'Fiera', '2026-12-20T10:00:00Z', 'contanti', 100, 0, 100, '{}', ?)`,
          )
          .run(id, status);
      const count = (sql: string) => (db.raw.prepare(sql).get() as { n: number }).n;
      return { db, sale, count };
    };

    it("senza vendite torna tra i prossimi e svuota il carico, le spese restano", async () => {
      const { db, sale, count } = await setup();
      sale("annullata", "cancelled"); // le vendite annullate non contano
      expect(await deactivateEvent(db, "e")).toBe("ok");
      expect(await getEvent(db, "e")).toMatchObject({ status: "planned", activated_at: null });
      expect(count("SELECT COUNT(*) AS n FROM event_stock")).toBe(0);
      expect(count("SELECT COUNT(*) AS n FROM event_expenses")).toBe(1);
      // eliminandolo poi tra i prossimi sparisce tutto, così il recupero non lo ricrea
      await deletePlannedEvent(db, "e");
      expect(count("SELECT COUNT(*) AS n FROM sales")).toBe(0);
      expect(count("SELECT COUNT(*) AS n FROM event_expenses")).toBe(0);
      expect(await backfillEventsFromSales(db)).toBe(0);
    });

    it("con una vendita valida non si disattiva e il carico resta", async () => {
      const { db, sale, count } = await setup();
      sale("v1", "completed");
      expect(await deactivateEvent(db, "e")).toBe("has-sales");
      expect(await getEvent(db, "e")).toMatchObject({ status: "active" });
      expect(count("SELECT COUNT(*) AS n FROM event_stock")).toBe(2);
    });

    it("con avvisi di ordini online da gestire non si disattiva", async () => {
      const { db } = await setup();
      db.raw.exec(
        `INSERT INTO online_alerts (order_id, order_number, customer_name, product_id, product_name, qty, kind, event_id, created_at)
         VALUES (1, '1', 'M. R.', 1, 'Ambra', 1, 'set_aside', 'e', 'x')`,
      );
      expect(await deactivateEvent(db, "e")).toBe("open-alerts");
    });

    it("solo l'evento attivo si disattiva", async () => {
      const { db } = await setup();
      await setEventStatus(db, "e", "closed");
      expect(await deactivateEvent(db, "e")).toBe("not-active");
      expect(await deactivateEvent(db, "manca")).toBe("not-active");
    });
  });
});
