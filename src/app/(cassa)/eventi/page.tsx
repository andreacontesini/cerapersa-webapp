import type { Metadata } from "next";
import { CARD_PADDING, Page, PageHeader, Section } from "@/components/layout/page";
import { cn } from "@/lib/utils";
import { connection } from "next/server";
import { getCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { getWooEnv } from "@/lib/env";
import { backfillEventsFromSales, listEvents, totalsByEvent } from "@/lib/events-repo";
import { formatEventDate, formatEventDateShort, formatTime, isoDateInRome } from "@/lib/time";
import { hasEventLoad } from "@/lib/event-stock-repo";
import { getOnlineStatus } from "@/lib/online-sync";
import { getPreflight } from "@/lib/preflight";
import { isTestMode } from "@/lib/woo/guard";
import { ActiveEvent } from "./active-event";
import { ClosedEvents } from "./closed-events";
import { EventForm } from "./event-form";
import { GettingStarted } from "./getting-started";
import { OnlineOrdersStatus } from "./online-status";
import { PlannedEvents } from "./planned-events";
import { PreflightCard } from "./preflight-card";

export const metadata: Metadata = { title: "Eventi" };

export default async function EventiPage() {
  await connection();
  let state;
  let loadedPieces = 0;
  try {
    const catalog = await getCatalog();
    state = catalog.event;
    loadedPieces = catalog.products.reduce((n, p) => n + (p.eventStock ?? 0), 0);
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
  const [events, totals, online] = await Promise.all([
    listEvents(db),
    totalsByEvent(db),
    getOnlineStatus(db),
  ]);
  const testMode = isTestMode(getWooEnv().WOO_WRITE_ALLOWLIST);
  const active = state.status === "active" ? events.find((e) => e.id === state.event.id) : null;
  const [preflight, loadDone] = active
    ? await Promise.all([getPreflight(db, active.id), hasEventLoad(db, active.id)])
    : [null, false];
  const ranAt = preflight ? new Date(preflight.ranAt) : null;
  const ranAtText = ranAt
    ? `${isoDateInRome(ranAt) === isoDateInRome() ? "oggi" : formatEventDate(isoDateInRome(ranAt))} alle ${formatTime(ranAt)}`
    : null;
  const planned = events
    .filter((e) => e.status === "planned")
    .map((e) => ({ ...e, longDate: formatEventDate(e.date) }));
  const closed = events.filter((e) => e.status === "closed").reverse();

  return (
    <Page className="max-w-3xl">
      <PageHeader
        title="Eventi"
        description="Prepara i prossimi mercatini e scegli quale attivare. Un solo evento attivo alla volta."
      />

      {state.status === "none" ? (
        <GettingStarted
          nextPlanned={
            planned[0]
              ? {
                  id: planned[0].id,
                  name: planned[0].name,
                  shortDate: formatEventDateShort(planned[0].date),
                  longDate: planned[0].longDate,
                }
              : null
          }
        />
      ) : null}

      {testMode ? (
        <p className="rounded-md border border-linea bg-muted px-4 py-3 text-xs">
          Modalità test: in cassa si possono caricare e vendere solo i prodotti di test.
        </p>
      ) : null}

      {active ? (
        <div className="flex flex-col gap-3">
          <ActiveEvent
            event={active}
            longDate={formatEventDate(active.date)}
            canDeactivate={(totals.get(active.id)?.salesCount ?? 0) === 0}
            loadedPieces={loadedPieces}
          />
          <OnlineOrdersStatus status={online} />
          <PreflightCard
            eventId={active.id}
            result={preflight}
            ranAtText={ranAtText}
            loadDone={loadDone}
            loadedPieces={loadedPieces}
          />
        </div>
      ) : null}

      <Section id="prossimi-eventi" title="Prossimi eventi" className="scroll-mt-28">
        <PlannedEvents events={planned} activeExists={state.status !== "none"} />
      </Section>

      <Section
        id="nuovo-evento"
        title="Nuovo evento"
        className={cn("scroll-mt-28 rounded-lg border border-linea bg-card", CARD_PADDING)}
      >
        <EventForm
          mode="create"
          defaultDate={isoDateInRome()}
          canActivate={state.status === "none"}
        />
      </Section>

      <ClosedEvents
        events={closed.map((e) => {
          const t = totals.get(e.id) ?? { income: 0, spent: 0, salesCount: 0 };
          return {
            id: e.id,
            name: e.name,
            subtitle: `${formatEventDate(e.date)}${e.location ? `, ${e.location}` : ""}`,
            salesCount: t.salesCount,
            income: t.income,
            net: t.income - t.spent,
          };
        })}
      />
    </Page>
  );
}
