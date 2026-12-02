import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getWooEnv } from "@/lib/env";
import { getCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { getActiveEvent } from "@/lib/event-stock-repo";
import { NO_EVENT_PAGE } from "@/lib/start-page";
import { eventBalance, listExpenses } from "@/lib/expenses-repo";
import { listSales } from "@/lib/sales-repo";
import { remainingAtEvent } from "@/lib/load";
import { formatEventDate } from "@/lib/time";
import { CloseEvent } from "./close-event";
import { LoadForm } from "./load-form";

export const metadata: Metadata = { title: "Carico" };

export default async function CaricoPage() {
  // Sempre al momento della richiesta: dati e variabili d'ambiente esistono solo a runtime
  await connection();
  const env = getWooEnv();
  const db = getDb();
  // Senza evento attivo il carico non ha senso: si parte dalla pagina Eventi
  if (!(await getActiveEvent(db))) redirect(NO_EVENT_PAGE);
  let snap;
  try {
    snap = await getCatalog();
  } catch (e) {
    return (
      <p role="alert" className="max-w-2xl rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
        Impossibile leggere i prodotti da WooCommerce: {(e as Error).message}
      </p>
    );
  }

  // Evento chiuso nel frattempo
  if (snap.event.status !== "active") redirect(NO_EVENT_PAGE);

  const { event } = snap.event;
  const writableIds = snap.testMode ? env.WOO_WRITE_ALLOWLIST : null;
  const [sales, expenses] = await Promise.all([
    listSales(db, event.id),
    listExpenses(db, event.id),
  ]);
  const summary = eventBalance(
    sales.map((s) => s.sale),
    expenses,
  );
  const remaining = remainingAtEvent(snap.products).map((p) => ({
    id: p.id,
    name: p.name,
    eventStock: p.eventStock ?? 0,
  }));

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-1 print:hidden">
        <h1 className="text-xl font-semibold">Carico per {event.name}</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Indica quanti pezzi porti al mercatino. Il totale su WooCommerce non cambia: se un cliente
          compra online un pezzo che non c&apos;è a casa, la cassa ti avvisa di metterlo da parte.
        </p>
      </header>

      {snap.testMode ? (
        <p className="rounded-md border border-linea bg-muted px-3 py-2 text-xs print:hidden">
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
        salesCount={summary.salesCount}
      />

      <CloseEvent eventName={event.name} remaining={remaining} summary={summary} />
    </div>
  );
}
