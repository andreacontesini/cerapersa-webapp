import type { D1Database } from "./db/d1";
import type { EventRow, EventTotals } from "./events-repo";

/**
 * Statistiche: totale complessivo e totali per anno, con i mercatini registrati in cassa,
 * le voci d'archivio (mercatini di prima dell'app, conti vendita, ...) e il negozio online.
 * Mercatini in cassa: lordo = vendite valide dopo gli sconti (annullate escluse),
 * netto = lordo − spese, come nel riepilogo evento. Archivio e negozio online hanno solo il
 * lordo: il netto comprende solo i mercatini in cassa.
 * L'archivio si inserisce direttamente su D1 (tabella archive_entries): nella pagina non c'è
 * un modulo.
 */

export interface ArchiveEntryRow {
  id: number;
  year: number;
  label: string;
  gross_cents: number;
  /** Mercatini compresi nella voce; null = nessuno (es. conto vendita) */
  events_count: number | null;
  note: string | null;
  created_at: string;
}

/** Negozio online: totale effettivo degli ordini dell'anno (dopo sconti e rimborsi, senza spedizioni). */
export interface OnlineYear {
  year: number;
  grossCents: number;
  ordersCount: number;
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

/** Vendite dirette dell'anno (cassa a mercatino spento), annullate escluse. */
export interface DirectYear {
  year: number;
  grossCents: number;
  salesCount: number;
}

/** Voce dell'anno con solo il lordo: vendite dirette, archivio o negozio online. */
export interface StatsExtra {
  kind: "direct" | "archive" | "online";
  label: string;
  gross: number;
  /** Mercatini compresi (archivio); null = nessuno */
  eventsCount: number | null;
  /** Ordini (negozio online) */
  ordersCount: number | null;
  /** Vendite (vendite dirette) */
  salesCount?: number | null;
  note: string | null;
}

export interface StatsYear {
  year: number;
  /** Tutto: mercatini in cassa, archivio e negozio online */
  gross: number;
  /** Solo mercatini in cassa */
  net: number;
  /** Mercatini dell'anno: in cassa più quelli d'archivio */
  eventsCount: number;
  /** Dal più recente */
  events: StatsEvent[];
  /** Vendite dirette, archivio, poi negozio online */
  extras: StatsExtra[];
}

export interface Stats {
  overall: {
    gross: number;
    net: number;
    /** Mercatini in tutto: in cassa più quelli d'archivio */
    eventsCount: number;
    /** Mercatini registrati in cassa */
    appEventsCount: number;
    /** Lordo d'archivio compreso nel totale */
    archiveGross: number;
    /** Lordo del negozio online compreso nel totale */
    onlineGross: number;
    /** Lordo delle vendite dirette compreso nel totale */
    directGross: number;
  };
  /** Dal più recente */
  years: StatsYear[];
}

const yearOf = (isoDate: string) => Number(isoDate.slice(0, 4));

/** Conta gli eventi conclusi e quello attivo; quelli in programma no. */
export function buildStats(
  events: readonly EventRow[],
  totals: ReadonlyMap<string, EventTotals>,
  archive: readonly Pick<
    ArchiveEntryRow,
    "year" | "label" | "gross_cents" | "events_count" | "note"
  >[],
  online: readonly OnlineYear[] = [],
  direct: readonly DirectYear[] = [],
): Stats {
  const years = new Map<number, StatsYear>();
  const yearEntry = (year: number) => {
    let y = years.get(year);
    if (!y) {
      y = { year, gross: 0, net: 0, eventsCount: 0, events: [], extras: [] };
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
  for (const d of direct) {
    if (d.salesCount === 0) continue;
    const y = yearEntry(d.year);
    y.extras.push({
      kind: "direct",
      label: "Vendite dirette",
      gross: d.grossCents,
      eventsCount: null,
      ordersCount: null,
      salesCount: d.salesCount,
      note: null,
    });
    y.gross += d.grossCents;
  }
  for (const a of archive) {
    const y = yearEntry(a.year);
    y.extras.push({
      kind: "archive",
      label: a.label,
      gross: a.gross_cents,
      eventsCount: a.events_count,
      ordersCount: null,
      note: a.note,
    });
    y.gross += a.gross_cents;
    y.eventsCount += a.events_count ?? 0;
  }
  for (const o of online) {
    // Anni senza ordini online: nessuna riga
    if (o.ordersCount === 0 && o.grossCents === 0) continue;
    const y = yearEntry(o.year);
    y.extras.push({
      kind: "online",
      label: "Negozio online",
      gross: o.grossCents,
      eventsCount: null,
      ordersCount: o.ordersCount,
      note: null,
    });
    y.gross += o.grossCents;
  }

  const list = [...years.values()].sort((a, b) => b.year - a.year);
  for (const y of list) y.events.sort((a, b) => b.date.localeCompare(a.date));
  const sumExtras = (kind: StatsExtra["kind"]) =>
    list.reduce(
      (s, y) => s + y.extras.filter((x) => x.kind === kind).reduce((t, x) => t + x.gross, 0),
      0,
    );
  return {
    overall: {
      gross: list.reduce((s, y) => s + y.gross, 0),
      net: list.reduce((s, y) => s + y.net, 0),
      eventsCount: list.reduce((s, y) => s + y.eventsCount, 0),
      appEventsCount: list.reduce((s, y) => s + y.events.length, 0),
      archiveGross: sumExtras("archive"),
      onlineGross: sumExtras("online"),
      directGross: sumExtras("direct"),
    },
    years: list,
  };
}

/**
 * Vendite dirette valide per anno. L'anno si legge all'ora italiana: a cavallo di Capodanno
 * è sempre ora solare, quindi basta un'ora in più rispetto a UTC.
 */
export async function directSalesByYear(db: D1Database): Promise<DirectYear[]> {
  const { results } = await db
    .prepare(
      `SELECT CAST(strftime('%Y', created_at, '+1 hour') AS INTEGER) AS year,
              SUM(total_cents) AS grossCents, COUNT(*) AS salesCount
       FROM sales WHERE channel = 'diretta' AND status = 'completed'
       GROUP BY year ORDER BY year DESC`,
    )
    .all<DirectYear>();
  return results;
}

export async function listArchive(db: D1Database): Promise<ArchiveEntryRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM archive_entries ORDER BY year DESC, id")
    .all<ArchiveEntryRow>();
  return results;
}
