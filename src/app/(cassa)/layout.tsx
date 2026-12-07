import { Suspense } from "react";
import { ActiveEventLabel } from "@/components/layout/active-event-label";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { getActiveEvent } from "@/lib/event-stock-repo";
import { navBadges, type NavBadges } from "@/lib/nav-badges";
import { recentErrorCount } from "@/lib/system-log";

// Tutte le pagine della cassa al momento della richiesta: su Cloudflare le pagine statiche
// richiederebbero una cache incrementale (non configurata) e risponderebbero con errore 500
export const dynamic = "force-dynamic";

export default async function CassaLayout({ children }: LayoutProps<"/">) {
  // Il proxy controlla solo la firma: qui si verifica l'utente su D1 (esiste, password non
  // cambiata altrove, non provvisoria, cassa non bloccata)
  const user = await requireUser();
  // Menu guidato: senza evento attivo si può aprire solo Eventi (lettura veloce su D1)
  const db = getDb();
  const [activeEvent, recentErrors] = await Promise.all([
    getActiveEvent(db).catch(() => null),
    // Pallino rosso sul menu dell'operatore se nel registro ci sono errori recenti
    recentErrorCount(db).catch(() => 0),
  ]);
  const hasEvent = activeEvent !== null;
  // Pallini di avviso sulle voci del menu: un errore qui non deve fermare la pagina
  const badges: NavBadges = await navBadges(db, activeEvent?.id ?? null).catch(() => ({}));
  return (
    <AppShell
      userName={user.display_name}
      hasEvent={hasEvent}
      badges={badges}
      recentErrors={recentErrors}
      eventSlot={
        <Suspense fallback={<span className="text-xs text-muted-foreground">Evento…</span>}>
          <ActiveEventLabel />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
