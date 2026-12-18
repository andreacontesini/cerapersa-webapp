import type { D1Database } from "./db/d1";
import type { EventRow, EventTotals } from "./events-repo";
import type { ArchiveMarketRow } from "./product-stats";

/**
 * Statistiche: totali per anno, con i mercatini registrati in cassa, i mercatini d'archivio
 * (prima dell'app, uno per uno), le altre voci d'archivio (conti vendita, ...) e il negozio
 * online. Mercatini in cassa: lordo = vendite valide dopo gli sconti (annullate escluse),
 * netto = lordo − spese, come nel riepilogo evento. Mercatini d'archivio: senza spese
 * annotate si usano spese stimate (ESTIMATED_MARKET_COSTS_CENTS). Vendite dirette, altre voci e negozio online:
 * netto = lordo (nessuna spesa).
 * L'archivio si inserisce direttamente su D1 (tabelle archive_markets e archive_entries):
 * nella pagina non c'è un modulo.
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

/** Voce dell'anno senza spese (netto = lordo): vendite dirette, archivio o negozio online. */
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

/**
 * Spese medie di un mercatino d'archivio senza spese annotate (indicate da Andrea):
 * iscrizione 50 €, benzina 15 €, pranzo 15 €.
 */
export const ESTIMATED_MARKET_COSTS_CENTS = 5000 + 1500 + 1500;

/** Mercatino prima dell'app (Step 41): solo l'anno, spese annotate o stimate. */
export interface StatsArchiveMarket {
  id: number;
  name: string;
  gross: number;
  /** Spese annotate o, senza, la stima ESTIMATED_MARKET_COSTS_CENTS */
  spent: number;
  spentEstimated: boolean;
  net: number;
  /** Primo giorno; null = solo l'anno */
  date: string | null;
  endDate: string | null;
}

export interface StatsYear {
  year: number;
  /** Tutto: mercatini in cassa, archivio e negozio online */
  gross: number;
  /** Tutto meno le spese dei mercatini (d'archivio senza spese annotate: spese stimate) */
  net: number;
  /** Almeno un mercatino con il netto noto */
  hasNet: boolean;
  /** Mercatini dell'anno: in cassa più quelli d'archivio */
  eventsCount: number;
  /** Lordo dei soli mercatini (in cassa e voci d'archivio con mercatini): base della media */
  marketsGross: number;
  /** Variazione del lordo sull'anno prima (0,12 = +12%); null senza l'anno prima */
  change: number | null;
  /** Dal più recente */
  events: StatsEvent[];
  /** Mercatini d'archivio, per nome */
  archiveMarkets: StatsArchiveMarket[];
  /** Vendite dirette, archivio, poi negozio online */
  extras: StatsExtra[];
}

export interface Stats {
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
  archiveMarkets: readonly Pick<
    ArchiveMarketRow,
    "id" | "year" | "name" | "gross_cents" | "spent_cents" | "date" | "end_date"
  >[] = [],
): Stats {
  const years = new Map<number, StatsYear>();
  const yearEntry = (year: number) => {
    let y = years.get(year);
    if (!y) {
      y = {
        year,
        gross: 0,
        net: 0,
        hasNet: false,
        eventsCount: 0,
        marketsGross: 0,
        change: null,
        events: [],
        archiveMarkets: [],
        extras: [],
      };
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
    y.marketsGross += t.income;
    y.net += net;
    y.hasNet = true;
    y.eventsCount += 1;
  }
  for (const m of archiveMarkets) {
    const y = yearEntry(m.year);
    const spentEstimated = m.spent_cents === null;
    const spent = m.spent_cents ?? ESTIMATED_MARKET_COSTS_CENTS;
    const net = m.gross_cents - spent;
    y.archiveMarkets.push({
      id: m.id,
      name: m.name,
      gross: m.gross_cents,
      spent,
      spentEstimated,
      net,
      date: m.date ?? null,
      endDate: m.end_date ?? null,
    });
    y.gross += m.gross_cents;
    y.marketsGross += m.gross_cents;
    y.eventsCount += 1;
    y.net += net;
    y.hasNet = true;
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
    y.net += d.grossCents;
    y.hasNet = true;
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
    y.net += a.gross_cents;
    y.hasNet = true;
    // Conti vendita e voci senza mercatini restano fuori dalla media per mercatino
    if (a.events_count) y.marketsGross += a.gross_cents;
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
    y.net += o.grossCents;
    y.hasNet = true;
  }

  const list = [...years.values()].sort((a, b) => b.year - a.year);
  for (const y of list) {
    y.events.sort((a, b) => b.date.localeCompare(a.date));
    // Con la data dal più recente, come i mercatini in cassa; senza data in fondo, per nome
    y.archiveMarkets.sort(
      (a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.name.localeCompare(b.name, "it"),
    );
  }
  for (const y of list) {
    const prev = years.get(y.year - 1);
    y.change = prev && prev.gross > 0 ? y.gross / prev.gross - 1 : null;
  }
  return {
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
