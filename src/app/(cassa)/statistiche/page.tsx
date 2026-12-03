import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getDb } from "@/lib/db/server";
import { backfillEventsFromSales, listEvents, totalsByEvent } from "@/lib/events-repo";
import { formatEuro } from "@/lib/money";
import { buildStats, listArchive, type StatsYear } from "@/lib/stats";
import { formatEventDateShort } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ArchiveEditor } from "./archive-editor";

export const metadata: Metadata = { title: "Statistiche" };

const euro = (cents: number) => formatEuro(cents).replace("-", "−");
const markets = (n: number) => `${n} ${n === 1 ? "mercatino" : "mercatini"}`;

/** Dati di tutti i mercatini: totale complessivo, totali per anno e singoli mercatini. */
export default async function StatistichePage() {
  await connection();
  const db = getDb();
  await backfillEventsFromSales(db);
  const [events, totals, archive] = await Promise.all([
    listEvents(db),
    totalsByEvent(db),
    listArchive(db),
  ]);
  const stats = buildStats(events, totals, archive);
  const { overall } = stats;

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Statistiche</h1>
        <p className="text-sm text-muted-foreground">
          Lordo: vendite valide dopo gli sconti, annullate escluse. Netto: lordo meno le spese
          dell&apos;evento.
        </p>
      </header>

      <section aria-label="Totale complessivo" className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1 rounded-lg border border-linea bg-card px-4 py-3">
          <span className="text-sm text-muted-foreground">Lordo complessivo</span>
          <span className="text-2xl font-semibold tabular-nums">{euro(overall.gross)}</span>
          <span className="text-xs text-muted-foreground">
            {markets(overall.eventsCount)}
            {overall.eventsCount !== overall.appEventsCount
              ? ` (${overall.appEventsCount} in cassa, ${overall.eventsCount - overall.appEventsCount} d'archivio)`
              : ""}
            {overall.archiveGross > 0 ? ` · archivio ${euro(overall.archiveGross)}` : ""}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-lg border border-linea bg-card px-4 py-3">
          <span className="text-sm text-muted-foreground">Netto complessivo (spese escluse)</span>
          <span
            className={cn("text-2xl font-semibold tabular-nums", overall.net < 0 && "text-mattone")}
          >
            {euro(overall.net)}
          </span>
          <span className="text-xs text-muted-foreground">
            {overall.archiveGross > 0
              ? "Solo mercatini in cassa: l'archivio non ha le spese"
              : "Mercatini in cassa"}
          </span>
        </div>
      </section>

      {stats.years.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ancora nessun dato: compariranno qui i mercatini con le loro vendite.
        </p>
      ) : (
        stats.years.map((y) => <YearSection key={y.year} y={y} />)
      )}

      <ArchiveEditor
        rows={archive.map((a) => ({
          year: a.year,
          grossCents: a.gross_cents,
          note: a.note,
          eventsCount: a.events_count,
        }))}
      />
    </div>
  );
}

function YearSection({ y }: { y: StatsYear }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-lg font-semibold">
          {y.year}
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {markets(y.eventsCount)}
          </span>
        </h2>
        <p className="flex gap-4 text-sm tabular-nums">
          <span>
            <span className="text-muted-foreground">Lordo </span>
            <span className="font-semibold">{euro(y.gross)}</span>
          </span>
          <span>
            <span className="text-muted-foreground">Netto </span>
            <span className={cn("font-semibold", y.net < 0 && "text-mattone")}>{euro(y.net)}</span>
            {y.archive ? <span className="text-muted-foreground">*</span> : null}
          </span>
        </p>
      </div>
      <div className="overflow-hidden rounded-lg border border-linea bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pl-4 font-normal">
                Mercatino
              </th>
              <th scope="col" className="w-24 py-2 text-right font-normal sm:w-28">
                Lordo
              </th>
              <th scope="col" className="w-24 py-2 pr-4 text-right font-normal sm:w-28">
                Netto
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {y.events.map((e) => (
              <tr key={e.id}>
                <td className="py-2.5 pl-4">
                  <Link
                    href={`/vendite?evento=${encodeURIComponent(e.id)}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {e.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {formatEventDateShort(e.date)} · {e.salesCount}{" "}
                    {e.salesCount === 1 ? "vendita" : "vendite"}
                    {e.active ? (
                      <span className="ml-2 rounded-sm bg-salvia-chiara px-1.5 py-px text-salvia-scura">
                        in corso
                      </span>
                    ) : null}
                  </span>
                </td>
                <td className="py-2.5 text-right tabular-nums">{euro(e.gross)}</td>
                <td
                  className={cn("py-2.5 pr-4 text-right tabular-nums", e.net < 0 && "text-mattone")}
                >
                  {euro(e.net)}
                </td>
              </tr>
            ))}
            {y.archive ? (
              <tr>
                <td className="py-2.5 pl-4">
                  <span className="font-medium">Archivio (prima dell&apos;app)</span>
                  {y.archive.note || y.archive.eventsCount !== null ? (
                    <span className="block text-xs text-muted-foreground">
                      {[
                        y.archive.eventsCount !== null ? markets(y.archive.eventsCount) : null,
                        y.archive.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                </td>
                <td className="py-2.5 text-right tabular-nums">{euro(y.archive.gross)}</td>
                <td className="py-2.5 pr-4 text-right text-muted-foreground">—</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {y.archive ? (
        <p className="text-xs text-muted-foreground">
          * Il netto comprende solo i mercatini in cassa: per l&apos;archivio c&apos;è solo il
          lordo.
        </p>
      ) : null}
    </section>
  );
}
