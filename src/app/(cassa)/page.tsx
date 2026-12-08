import type { Metadata } from "next";
import { connection } from "next/server";
import { PosScreen } from "@/components/pos/pos-screen";
import { openAlerts } from "@/lib/alerts-repo";
import { getDb } from "@/lib/db/server";
import { getCatalog } from "@/lib/catalog-cache";
import { getEventGoal } from "@/lib/expenses-repo";
import { hasEventLoad } from "@/lib/event-stock-repo";
import { reservedByProduct } from "@/lib/reservations";

export const metadata: Metadata = { title: "Cassa" };

export default async function CassaPage() {
  // Sempre al momento della richiesta: dati e variabili d'ambiente esistono solo a runtime
  await connection();
  const db = getDb();
  let snap;
  try {
    snap = await getCatalog();
  } catch (e) {
    return (
      <p role="alert" className="max-w-2xl rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
        Impossibile contattare WooCommerce: {(e as Error).message}
      </p>
    );
  }

  // Nessun mercatino attivo: la cassa fa vendite dirette (giacenza del magazzino)
  if (snap.event.status !== "active") {
    const reserved = await reservedByProduct(db).catch(() => ({}));
    return (
      <PosScreen
        event={null}
        initialProducts={snap.products}
        initialAlerts={[]}
        initialReserved={reserved}
      />
    );
  }

  const [alerts, loadDone, goal] = await Promise.all([
    openAlerts(db, snap.event.event.id),
    hasEventLoad(db, snap.event.event.id),
    getEventGoal(db, snap.event.event.id),
  ]);
  return (
    <PosScreen
      event={snap.event.event}
      initialProducts={snap.products}
      initialAlerts={alerts}
      loadDone={loadDone}
      initialGoal={goal}
    />
  );
}
