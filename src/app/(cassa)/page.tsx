import Link from "next/link";
import { connection } from "next/server";
import { PosScreen } from "@/components/pos/pos-screen";
import { Button } from "@/components/ui/button";
import { openAlerts } from "@/lib/alerts-repo";
import { getDb } from "@/lib/db/server";
import { loadPosSnapshot } from "@/lib/events";

export default async function CassaPage() {
  // Sempre al momento della richiesta: dati e variabili d'ambiente esistono solo a runtime
  await connection();
  let snap;
  try {
    snap = await loadPosSnapshot();
  } catch (e) {
    return (
      <p role="alert" className="max-w-2xl rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
        Impossibile contattare WooCommerce: {(e as Error).message}
      </p>
    );
  }

  if (snap.event.status !== "active") {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-xl font-semibold">Cassa</h1>
        <p className="text-muted-foreground">
          {snap.event.status === "conflict"
            ? "L'evento va riparato prima di vendere."
            : "Per vendere serve un evento attivo: crea il mercatino in cui ti trovi."}
        </p>
        <div className="pt-2">
          <Button size="lg" render={<Link href="/eventi" />} nativeButton={false}>
            {snap.event.status === "conflict" ? "Ripara l'evento" : "Crea evento"}
          </Button>
        </div>
      </div>
    );
  }

  const alerts = await openAlerts(getDb(), snap.event.event.id);
  return (
    <PosScreen event={snap.event.event} initialProducts={snap.products} initialAlerts={alerts} />
  );
}
