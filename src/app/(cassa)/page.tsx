import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PosScreen } from "@/components/pos/pos-screen";
import { openAlerts } from "@/lib/alerts-repo";
import { getDb } from "@/lib/db/server";
import { getCatalog } from "@/lib/catalog-cache";
import { getEventGoal } from "@/lib/expenses-repo";
import { getActiveEvent, hasEventLoad } from "@/lib/event-stock-repo";
import { NO_EVENT_PAGE } from "@/lib/start-page";

export const metadata: Metadata = { title: "Cassa" };

export default async function CassaPage() {
  // Sempre al momento della richiesta: dati e variabili d'ambiente esistono solo a runtime
  await connection();
  const db = getDb();
  // Senza evento attivo si parte dalla pagina Eventi (percorso guidato: evento → carico → cassa).
  // Controllo su D1 prima di chiedere i prodotti: niente attese né errori di WooCommerce
  if (!(await getActiveEvent(db))) redirect(NO_EVENT_PAGE);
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

  // Evento chiuso nel frattempo
  if (snap.event.status !== "active") redirect(NO_EVENT_PAGE);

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
