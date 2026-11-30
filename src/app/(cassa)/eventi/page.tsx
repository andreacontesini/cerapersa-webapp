import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { getWooEnv } from "@/lib/env";
import { backfillEventsFromSales, listEvents, totalsByEvent } from "@/lib/events-repo";
import { formatEuro } from "@/lib/money";
import { formatEventDate, isoDateInRome } from "@/lib/time";
import { isTestMode } from "@/lib/woo/guard";
import { cn } from "@/lib/utils";
import { ActiveEvent } from "./active-event";
import { EventForm } from "./event-form";
import { PlannedEvents } from "./planned-events";

export const metadata: Metadata = { title: "Eventi" };

export default async function EventiPage() {
  await connection();
  let state;
  try {
    state = (await getCatalog()).event;
  } catch (e) {
    return (
      <div className="flex max-w-2xl flex-col gap-3">
        <h1 className="text-xl font-semibold">Eventi</h1>
        <p role="alert" className="rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
          Impossibile leggere l&apos;evento da WooCommerce: {(e as Error).message}
        </p>
      </div>
    );
  }
  const db = getDb();
  await backfillEventsFromSales(db);
  const [events, totals] = await Promise.all([listEvents(db), totalsByEvent(db)]);
  const testMode = isTestMode(getWooEnv().WOO_WRITE_ALLOWLIST);
  const active = state.status === "active" ? events.find((e) => e.id === state.event.id) : null;
  const planned = events
    .filter((e) => e.status === "planned")
    .map((e) => ({ ...e, longDate: formatEventDate(e.date) }));
  const closed = events.filter((e) => e.status === "closed").reverse();

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Eventi</h1>
        <p className="text-sm text-muted-foreground">
          Prepara i prossimi mercatini e scegli quale attivare. Un solo evento attivo alla volta.
        </p>
      </header>

      {testMode ? (
        <p className="rounded-md border border-linea bg-muted px-3 py-2 text-xs">
          Modalità test: in cassa si possono caricare e vendere solo i prodotti di test.
        </p>
      ) : null}

      {active ? <ActiveEvent event={active} longDate={formatEventDate(active.date)} /> : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Prossimi eventi</h2>
        <PlannedEvents events={planned} activeExists={state.status !== "none"} />
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-linea bg-card p-5">
        <h2 className="text-sm font-semibold">Nuovo evento</h2>
        <EventForm
          mode="create"
          defaultDate={isoDateInRome()}
          canActivate={state.status === "none"}
        />
      </section>

      {closed.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Eventi conclusi</h2>
          <div className="overflow-x-auto rounded-lg border border-linea bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-linea text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pl-4 font-normal">
                    Evento
                  </th>
                  <th scope="col" className="w-20 py-2 text-right font-normal">
                    Vendite
                  </th>
                  <th scope="col" className="w-28 py-2 text-right font-normal">
                    Incassato
                  </th>
                  <th scope="col" className="w-28 py-2 text-right font-normal">
                    Netto
                  </th>
                  <th scope="col" className="w-28 py-2 pr-4">
                    <span className="sr-only">Riepilogo</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {closed.map((e) => {
                  const t = totals.get(e.id) ?? { income: 0, spent: 0, salesCount: 0 };
                  const net = t.income - t.spent;
                  return (
                    <tr key={e.id}>
                      <td className="py-2.5 pl-4">
                        <p className="font-medium">{e.name}</p>
                        <p className="text-xs text-muted-foreground first-letter:uppercase">
                          {formatEventDate(e.date)}
                          {e.location ? `, ${e.location}` : ""}
                        </p>
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{t.salesCount}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatEuro(t.income)}</td>
                      <td
                        className={cn(
                          "py-2.5 text-right font-medium tabular-nums",
                          net < 0 && "text-mattone",
                        )}
                      >
                        {formatEuro(net)}
                      </td>
                      <td className="py-2.5 pr-4 text-right">
                        <Link
                          href={`/vendite?evento=${encodeURIComponent(e.id)}`}
                          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                          Riepilogo
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
