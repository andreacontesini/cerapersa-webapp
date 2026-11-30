import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  backfillEventsFromSales,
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
