import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getWooEnv } from "@/lib/env";
import { loadPosSnapshot } from "@/lib/events";
import { remainingAtEvent } from "@/lib/load";
import { formatEventDate } from "@/lib/time";
import { CloseEvent } from "./close-event";
import { LoadForm } from "./load-form";

export const metadata: Metadata = { title: "Carico" };

export default async function CaricoPage() {
  // Sempre al momento della richiesta: dati e variabili d'ambiente esistono solo a runtime
  await connection();
  const env = getWooEnv();
  let snap;
  try {
    snap = await loadPosSnapshot(env);
  } catch (e) {
    return (
      <p role="alert" className="max-w-2xl rounded-xl bg-mattone-chiaro px-4 py-3 text-mattone">
        Impossibile leggere i prodotti da WooCommerce: {(e as Error).message}
      </p>
    );
  }

  if (snap.event.status !== "active") {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Carico</h1>
        <p className="text-muted-foreground">
          {snap.event.status === "conflict"
            ? "L'evento va riparato prima di caricare i pezzi."
            : "Per indicare i pezzi che porti al mercatino serve un evento attivo."}
        </p>
        <div className="pt-2">
          <Button size="lg" render={<Link href="/eventi" />} nativeButton={false}>
            {snap.event.status === "conflict" ? "Ripara l'evento" : "Crea evento"}
          </Button>
        </div>
      </div>
    );
  }

  const { event } = snap.event;
  const writableIds = snap.testMode ? env.WOO_WRITE_ALLOWLIST : null;
  const remaining = remainingAtEvent(snap.products).map((p) => ({
    id: p.id,
    name: p.name,
    eventStock: p.eventStock ?? 0,
  }));

  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-24 print:pb-0">
      <header className="flex flex-col gap-1 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">Carico per {event.name}</h1>
        <p className="max-w-prose text-muted-foreground">
          Indica quanti pezzi porti al mercatino. Restano nel totale di WooCommerce, ma il negozio
          online considera disponibili solo quelli rimasti a casa.
        </p>
      </header>

      {snap.testMode ? (
        <p className="rounded-xl border border-linea bg-muted px-4 py-3 text-sm print:hidden">
          Modalità test: puoi caricare solo il prodotto di test. Gli altri prodotti sono in sola
          lettura.
        </p>
      ) : null}

      {/* key: dopo ogni salvataggio il modulo riparte dai dati aggiornati */}
      <LoadForm
        key={snap.products.map((p) => `${p.id}:${p.eventStock}:${p.stockTotal}`).join("|")}
        products={snap.products}
        writableIds={writableIds}
        eventName={event.name}
        eventDate={formatEventDate(event.date)}
      />

      <CloseEvent eventName={event.name} remaining={remaining} />
    </div>
  );
}
