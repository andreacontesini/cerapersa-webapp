import { Suspense } from "react";
import { ActiveEventLabel } from "@/components/layout/active-event-label";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth/server";

// Tutte le pagine della cassa al momento della richiesta: su Cloudflare le pagine statiche
// richiederebbero una cache incrementale (non configurata) e risponderebbero con errore 500
export const dynamic = "force-dynamic";

export default async function CassaLayout({ children }: LayoutProps<"/">) {
  // Il proxy controlla solo la firma: qui si verifica l'utente su D1 (esiste, password non
  // cambiata altrove, non provvisoria, cassa non bloccata)
  const user = await requireUser();
  return (
    <AppShell
      userName={user.display_name}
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
