import { connection } from "next/server";
import type { Metadata } from "next";
import { getWooEnv } from "@/lib/env";
import { getActiveEventState } from "@/lib/events";
import { formatEventDate, isoDateInRome } from "@/lib/time";
import { isTestMode } from "@/lib/woo/guard";
import { ActiveEvent } from "./active-event";
import { EventForm } from "./event-form";
import { RepairEvent } from "./repair-event";

export const metadata: Metadata = { title: "Eventi" };

export default async function EventiPage() {
  // Sempre al momento della richiesta: dati e variabili d'ambiente esistono solo a runtime
  await connection();
  let state;
  try {
    state = await getActiveEventState();
  } catch (e) {
    return (
      <div className="flex max-w-2xl flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Eventi</h1>
        <p role="alert" className="rounded-xl bg-mattone-chiaro px-4 py-3 text-mattone">
          Impossibile leggere l&apos;evento da WooCommerce: {(e as Error).message}
        </p>
      </div>
    );
  }
  const testMode = isTestMode(getWooEnv().WOO_WRITE_ALLOWLIST);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Eventi</h1>
        <p className="text-muted-foreground">
          Un evento alla volta: il mercatino in cui stai vendendo.
        </p>
      </header>

      {testMode ? (
        <p className="rounded-xl border border-linea bg-muted px-4 py-3 text-sm">
          Modalità test: l&apos;evento viene salvato solo sul prodotto di test, gli altri prodotti
          del negozio non vengono toccati.
        </p>
      ) : null}

      {state.status === "active" ? (
        <ActiveEvent event={state.event} longDate={formatEventDate(state.event.date)} />
      ) : state.status === "conflict" ? (
        <RepairEvent
          events={state.events.map((e) => ({ ...e, longDate: formatEventDate(e.date) }))}
        />
      ) : (
        <section className="flex flex-col gap-5 rounded-2xl border border-linea bg-card p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">Nuovo evento</h2>
            <p className="text-muted-foreground">
              Diventa subito l&apos;evento attivo e viene salvato su WooCommerce.
            </p>
          </div>
          <EventForm mode="create" defaultDate={isoDateInRome()} />
        </section>
      )}
    </div>
  );
}
