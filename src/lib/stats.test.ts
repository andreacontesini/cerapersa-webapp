import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import type { EventRow, EventTotals } from "./events-repo";
import {
  buildStats,
  deleteArchiveYear,
  listArchive,
  parseArchiveInput,
  saveArchiveYear,
} from "./stats";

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

describe("statistiche dei mercatini", () => {
  it("totali per anno e complessivi, eventi dal più recente, quelli in programma esclusi", () => {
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
    expect(stats.years.map((y) => [y.year, y.gross, y.net])).toEqual([
      [2026, 42000, 7000],
      [2025, 50000, 42000],
    ]);
    expect(stats.years[0].events.map((e) => [e.id, e.active])).toEqual([
      ["c", true],
      ["b", false],
    ]);
    // Evento senza vendite né spese: c'è, a zero
    expect(stats.years[1].events.map((e) => [e.id, e.gross, e.net])).toEqual([
      ["a", 50000, 42000],
      ["e", 0, 0],
    ]);
    expect(stats.overall).toEqual({
      gross: 92000,
      net: 49000,
      eventsCount: 4,
      appEventsCount: 4,
      archiveGross: 0,
    });
  });

  it("l'archivio si somma al lordo dell'anno ma non al netto, anche in anni senza mercatini in cassa", () => {
    const stats = buildStats(
      [ev("a", "2026-11-10")],
      totals([["a", { income: 10000, spent: 2000, salesCount: 3 }]]),
      [
        { year: 2024, gross_cents: 150000, note: null, events_count: 5 },
        { year: 2026, gross_cents: 120000, note: "fino al 3 dicembre", events_count: null },
      ],
    );
    expect(
      stats.years.map((y) => [
        y.year,
        y.gross,
        y.net,
        y.archive?.gross ?? null,
        y.events.length,
        y.eventsCount,
      ]),
    ).toEqual([
      // Numero di mercatini d'archivio non indicato: contano solo quelli in cassa
      [2026, 130000, 8000, 120000, 1, 1],
      [2024, 150000, 0, 150000, 0, 5],
    ]);
    expect(stats.years[1].archive?.eventsCount).toBe(5);
    expect(stats.years[0].archive?.note).toBe("fino al 3 dicembre");
    expect(stats.overall).toEqual({
      gross: 280000,
      net: 8000,
      eventsCount: 6,
      appEventsCount: 1,
      archiveGross: 270000,
    });
  });

  it("valida l'archivio", () => {
    expect(parseArchiveInput({ year: "2024", amount: "1500", note: "" })).toEqual({
      ok: true,
      value: { year: 2024, grossCents: 150000, note: null, eventsCount: null },
    });
    expect(parseArchiveInput({ year: "2024", amount: "1500", note: "", events: " 7 " })).toEqual({
      ok: true,
      value: { year: 2024, grossCents: 150000, note: null, eventsCount: 7 },
    });
    expect(parseArchiveInput({ year: "2024", amount: "1", note: "", events: "-1" }).ok).toBe(false);
    expect(parseArchiveInput({ year: "2024", amount: "1", note: "", events: "tre" }).ok).toBe(
      false,
    );
    expect(parseArchiveInput({ year: " 2026 ", amount: "1200,50", note: " fino a oggi " })).toEqual(
      {
        ok: true,
        value: { year: 2026, grossCents: 120050, note: "fino a oggi", eventsCount: null },
      },
    );
    expect(parseArchiveInput({ year: "24", amount: "1", note: "" }).ok).toBe(false);
    expect(parseArchiveInput({ year: "1999", amount: "1", note: "" }).ok).toBe(false);
    expect(parseArchiveInput({ year: "2024", amount: "0", note: "" }).ok).toBe(false);
    expect(parseArchiveInput({ year: "2024", amount: "1.500", note: "" }).ok).toBe(false);
  });

  it("un valore per anno: salvare di nuovo lo corregge", async () => {
    const db = createTestDb();
    await saveArchiveYear(db, { year: 2024, grossCents: 100, note: null, eventsCount: null });
    await saveArchiveYear(db, { year: 2025, grossCents: 200, note: "x", eventsCount: 2 });
    await saveArchiveYear(
      db,
      { year: 2024, grossCents: 150000, note: "corretto", eventsCount: 5 },
      1,
    );
    expect(
      (await listArchive(db)).map((r) => [r.year, r.gross_cents, r.note, r.events_count]),
    ).toEqual([
      [2025, 200, "x", 2],
      [2024, 150000, "corretto", 5],
    ]);
    await deleteArchiveYear(db, 2025);
    expect((await listArchive(db)).map((r) => r.year)).toEqual([2024]);
  });
});
