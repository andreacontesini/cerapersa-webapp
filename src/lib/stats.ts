import type { D1Database } from "./db/d1";
import type { EventRow, EventTotals } from "./events-repo";

/**
 * Statistiche dei mercatini: totale complessivo e totali per anno, con i singoli mercatini.
 * Stesse definizioni del riepilogo evento: lordo = vendite valide dopo gli sconti (annullate
 * escluse), netto = lordo − spese. L'archivio di prima dell'app ha solo il lordo e si
 * inserisce direttamente su D1 (tabella archive_totals): nella pagina non c'è un modulo.
 */

export interface ArchiveRow {
  year: number;
  gross_cents: number;
  note: string | null;
  /** Mercatini fatti nell'anno prima dell'app; null = non noto */
  events_count: number | null;
  updated_at: string;
  updated_by: number | null;
}

export interface StatsEvent {
  id: string;
  name: string;
  date: string;
  active: boolean;
  salesCount: number;
  gross: number;
  spent: number;
  net: number;
}

export interface StatsYear {
  year: number;
  /** Mercatini dell'app più archivio */
  gross: number;
  /** Solo mercatini dell'app (l'archivio non ha il netto) */
  net: number;
  /** Mercatini dell'anno: in cassa più quelli d'archivio */
  eventsCount: number;
  /** Lordo d'archivio dell'anno; null se non c'è */
  archive: { gross: number; note: string | null; eventsCount: number | null } | null;
  /** Dal più recente */
  events: StatsEvent[];
}

export interface Stats {
  overall: {
    gross: number;
    net: number;
    /** Mercatini in tutto: in cassa più quelli d'archivio */
    eventsCount: number;
    /** Mercatini registrati in cassa */
    appEventsCount: number;
    /** Lordo d'archivio compreso nel totale (il netto non lo comprende) */
    archiveGross: number;
  };
  /** Dal più recente */
  years: StatsYear[];
}

const yearOf = (isoDate: string) => Number(isoDate.slice(0, 4));

/** Conta gli eventi conclusi e quello attivo; quelli in programma no. */
export function buildStats(
  events: readonly EventRow[],
  totals: ReadonlyMap<string, EventTotals>,
  archive: readonly (Pick<ArchiveRow, "year" | "gross_cents" | "note"> & {
    events_count?: number | null;
  })[],
): Stats {
  const years = new Map<number, StatsYear>();
  const yearEntry = (year: number) => {
    let y = years.get(year);
    if (!y) {
      y = { year, gross: 0, net: 0, eventsCount: 0, archive: null, events: [] };
      years.set(year, y);
    }
    return y;
  };

  for (const e of events) {
    if (e.status === "planned") continue;
    const t = totals.get(e.id) ?? { income: 0, spent: 0, salesCount: 0 };
    const y = yearEntry(yearOf(e.date));
    const net = t.income - t.spent;
    y.events.push({
      id: e.id,
      name: e.name,
      date: e.date,
      active: e.status === "active",
      salesCount: t.salesCount,
      gross: t.income,
      spent: t.spent,
      net,
    });
    y.gross += t.income;
    y.net += net;
    y.eventsCount += 1;
  }
  for (const a of archive) {
    const y = yearEntry(a.year);
    const count = a.events_count ?? null;
    y.archive = { gross: a.gross_cents, note: a.note, eventsCount: count };
    y.gross += a.gross_cents;
    y.eventsCount += count ?? 0;
  }

  const list = [...years.values()].sort((a, b) => b.year - a.year);
  for (const y of list) y.events.sort((a, b) => b.date.localeCompare(a.date));
  return {
    overall: {
      gross: list.reduce((s, y) => s + y.gross, 0),
      net: list.reduce((s, y) => s + y.net, 0),
      eventsCount: list.reduce((s, y) => s + y.eventsCount, 0),
      appEventsCount: list.reduce((s, y) => s + y.events.length, 0),
      archiveGross: archive.reduce((s, a) => s + a.gross_cents, 0),
    },
    years: list,
  };
}

export async function listArchive(db: D1Database): Promise<ArchiveRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM archive_totals ORDER BY year DESC")
    .all<ArchiveRow>();
  return results;
}
