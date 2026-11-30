import { connection } from "next/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getActiveEventState } from "@/lib/events";
import { formatEventDate } from "@/lib/time";

export default async function CassaPage() {
  // Sempre al momento della richiesta: dati e variabili d'ambiente esistono solo a runtime
  await connection();
  let state;
  try {
    state = await getActiveEventState();
  } catch (e) {
    return (
      <p role="alert" className="max-w-2xl rounded-xl bg-mattone-chiaro px-4 py-3 text-mattone">
        Impossibile contattare WooCommerce: {(e as Error).message}
      </p>
    );
  }

  if (state.status !== "active") {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Cassa</h1>
        <p className="text-muted-foreground">
          {state.status === "conflict"
            ? "L'evento va riparato prima di vendere."
            : "Per vendere serve un evento attivo: crea il mercatino in cui ti trovi."}
        </p>
        <div className="pt-2">
          <Button size="lg" render={<Link href="/eventi" />} nativeButton={false}>
            {state.status === "conflict" ? "Ripara l'evento" : "Crea evento"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-xl flex-col gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{state.event.name}</h1>
      <p className="text-muted-foreground first-letter:uppercase">
        {formatEventDate(state.event.date)}
      </p>
      <p className="pt-2">
        Prossimo passo: carica i pezzi che porti al mercatino. La griglia dei prodotti arriva con lo
        Step 6.
      </p>
    </div>
  );
}
