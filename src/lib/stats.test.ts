import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import type { EventRow, EventTotals } from "./events-repo";
import { backfillEventsFromSales, listEvents, totalsByEvent } from "./events-repo";
import { buildStats, directSalesByYear, listArchive } from "./stats";

const ev = (id: string, date: string, status: EventRow["status"] = "closed"): EventRow => ({
  id,
  name: `Mercatino ${id}`,
  date,
  location: null,
  status,
  created_at: "2026-01-01T00:00:00Z",
  activated_at: null,
  closed_at: null,
});
const totals = (entries: [string, EventTotals][]) => new Map(entries);
const entry = (year: number, label: string, gross_cents: number, events_count: number | null) => ({
  year,
  label,
  gross_cents,
  events_count,
  note: null,
});

describe("statistiche", () => {
  it("totali per anno e variazione sull'anno prima, eventi dal più recente, quelli in programma esclusi", () => {
    const stats = buildStats(
      [
        ev("a", "2025-11-10"),
        ev("b", "2026-03-01"),
        ev("c", "2026-12-08", "active"),
        ev("d", "2026-12-20", "planned"),
        ev("e", "2025-05-04"),
      ],
      totals([
        ["a", { income: 50000, spent: 8000, salesCount: 20 }],
        ["b", { income: 30000, spent: 35000, salesCount: 9 }],
        ["c", { income: 12000, spent: 0, salesCount: 4 }],
        ["d", { income: 999, spent: 0, salesCount: 1 }],
      ]),
      [],
    );
    expect(stats.years.map((y) => [y.year, y.gross, y.net, y.eventsCount])).toEqual([
      [2026, 42000, 7000, 2],
      [2025, 50000, 42000, 2],
    ]);
    expect(stats.years[0].events.map((e) => [e.id, e.active])).toEqual([
      ["c", true],
      ["b", false],
    ]);
    expect(stats.years.map((y) => [y.marketsGross, y.change])).toEqual([
      [42000, expect.closeTo(-0.16)],
      [50000, null],
    ]);
  });

  it("archivio (più voci per anno) e negozio online: netto = lordo, mercatini contati dove indicati", () => {
    const stats = buildStats(
      [ev("a", "2026-11-10")],
      totals([["a", { income: 10000, spent: 2000, salesCount: 3 }]]),
      [
        entry(2025, "Mercatini prima dell'app", 150000, 5),
        entry(2025, "Conto vendita", 20000, null),
        entry(2026, "Mercatini prima dell'app", 120000, 4),
      ],
      [
        { year: 2026, grossCents: 30000, ordersCount: 6 },
        { year: 2025, grossCents: 40000, ordersCount: 9 },
        // Anno senza ordini: nessuna riga e nessun anno vuoto
        { year: 2024, grossCents: 0, ordersCount: 0 },
      ],
    );
    expect(stats.years.map((y) => [y.year, y.gross, y.net, y.eventsCount])).toEqual([
      [2026, 160000, 158000, 5],
      [2025, 210000, 210000, 5],
    ]);
    expect(stats.years[1].extras.map((x) => [x.kind, x.label, x.gross, x.ordersCount])).toEqual([
      ["archive", "Mercatini prima dell'app", 150000, null],
      ["archive", "Conto vendita", 20000, null],
      ["online", "Negozio online", 40000, 9],
    ]);
    // Il conto vendita (senza mercatini) resta fuori dalla base della media per mercatino
    expect(stats.years.map((y) => y.marketsGross)).toEqual([130000, 150000]);
    expect(stats.years[0].change).toBeCloseTo(160000 / 210000 - 1);
  });

  it("la migrazione porta l'archivio annuale nelle voci, dal più recente", async () => {
    const db = createTestDb();
    db.raw.exec(
      `INSERT INTO archive_entries (year, label, gross_cents, events_count, note, created_at)
       VALUES (2024, 'Mercatini', 100, 5, NULL, '2026-12-03'),
              (2025, 'Mercatini', 200, NULL, 'x', '2026-12-03'),
              (2025, 'Conto vendita', 50, NULL, NULL, '2026-12-03')`,
    );
    expect(
      (await listArchive(db)).map((r) => [r.year, r.label, r.gross_cents, r.events_count]),
    ).toEqual([
      [2025, "Mercatini", 200, null],
      [2025, "Conto vendita", 50, null],
      [2024, "Mercatini", 100, 5],
    ]);
  });

  it("vendite dirette: riga per anno nel lordo, mai mercatini né eventi", async () => {
    const db = createTestDb();
    const add = (id: string, at: string, total: number, channel: string, status = "completed") =>
      db.raw
        .prepare(
          `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
             discount_cents, total_cents, stock_plan, status, channel)
           VALUES (?, ?, ?, ?, 'contanti', ?, 0, ?, '{}', ?, ?)`,
        )
        .run(
          id,
          channel === "diretta" ? "diretta" : "e1",
          channel === "diretta" ? "Vendita diretta" : "Mercatino",
          at,
          total,
          total,
          status,
          channel,
        );
    add("m1", "2026-05-01T10:00:00Z", 3000, "mercatino");
    add("d1", "2026-06-01T12:00:00Z", 2400, "diretta");
    add("d2", "2026-07-01T12:00:00Z", 500, "diretta");
    add("d3", "2026-07-02T12:00:00Z", 900, "diretta", "cancelled");
    // 31/12 alle 23:30 UTC è già il 1° gennaio in Italia
    add("d4", "2025-12-31T23:30:00Z", 1000, "diretta");

    await backfillEventsFromSales(db);
    const events = await listEvents(db);
    expect(events.map((e) => e.id)).toEqual(["e1"]);
    const totals = await totalsByEvent(db);
    expect([...totals.keys()]).toEqual(["e1"]);
    const direct = await directSalesByYear(db);
    expect(direct).toEqual([{ year: 2026, grossCents: 3900, salesCount: 3 }]);

    const stats = buildStats(events, totals, [], [], direct);
    expect(stats.years[0].gross).toBe(6900);
    // Vendite dirette senza spese: netto = lordo
    const e1 = totals.get("e1")!;
    expect(stats.years[0].net).toBe(e1.income - e1.spent + 3900);
    // Le vendite dirette non entrano nella media per mercatino
    expect(stats.years[0].marketsGross).toBe(3000);
    expect(stats.years[0].eventsCount).toBe(1);
    expect(stats.years[0].extras).toEqual([
      {
        kind: "direct",
        label: "Vendite dirette",
        gross: 3900,
        eventsCount: null,
        ordersCount: null,
        salesCount: 3,
        note: null,
      },
    ]);
  });

  it("mercatini d'archivio uno per uno: lordo, media; senza spese annotate spese stimate di 80 €", () => {
    const stats = buildStats(
      [ev("a", "2026-11-10")],
      totals([["a", { income: 10000, spent: 2000, salesCount: 3 }]]),
      [entry(2025, "Conto vendita", 20000, null)],
      [],
      [],
      [
        {
          id: 1,
          year: 2026,
          name: "Zeta",
          gross_cents: 30000,
          spent_cents: 5000,
          date: null,
          end_date: null,
        },
        {
          id: 2,
          year: 2026,
          name: "Alfa",
          gross_cents: 20000,
          spent_cents: null,
          date: null,
          end_date: null,
        },
        {
          id: 3,
          year: 2025,
          name: "Beta",
          gross_cents: 40000,
          spent_cents: null,
          date: null,
          end_date: null,
        },
      ],
    );
    const [y26, y25] = stats.years;
    expect(y26.archiveMarkets.map((m) => [m.name, m.spent, m.spentEstimated, m.net])).toEqual([
      ["Alfa", 8000, true, 12000],
      ["Zeta", 5000, false, 25000],
    ]);
    expect([y26.gross, y26.net, y26.hasNet, y26.eventsCount, y26.marketsGross]).toEqual([
      60000,
      45000,
      true,
      3,
      60000,
    ]);
    // 2025: mercatino con le spese stimate + conto vendita (netto = lordo, non è un mercatino)
    expect([y25.gross, y25.net, y25.hasNet, y25.eventsCount, y25.marketsGross]).toEqual([
      60000,
      52000,
      true,
      1,
      40000,
    ]);
  });

  it("mercatini d'archivio: con la data dal più recente, senza data in fondo per nome", () => {
    const stats = buildStats(
      [],
      totals([]),
      [],
      [],
      [],
      [
        {
          id: 1,
          year: 2025,
          name: "Zeta",
          gross_cents: 100,
          spent_cents: null,
          date: null,
          end_date: null,
        },
        {
          id: 2,
          year: 2025,
          name: "Alfa",
          gross_cents: 100,
          spent_cents: null,
          date: null,
          end_date: null,
        },
        {
          id: 3,
          year: 2025,
          name: "Primo",
          gross_cents: 100,
          spent_cents: null,
          date: "2025-04-27",
          end_date: null,
        },
        {
          id: 4,
          year: 2025,
          name: "Natale",
          gross_cents: 100,
          spent_cents: null,
          date: "2025-12-07",
          end_date: "2025-12-08",
        },
      ],
    );
    expect(stats.years[0].archiveMarkets.map((m) => [m.name, m.date, m.endDate])).toEqual([
      ["Natale", "2025-12-07", "2025-12-08"],
      ["Primo", "2025-04-27", null],
      ["Alfa", null, null],
      ["Zeta", null, null],
    ]);
  });
});
