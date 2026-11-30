import { Suspense } from "react";
import { ActiveEventLabel } from "@/components/layout/active-event-label";
import { AppShell } from "@/components/layout/app-shell";

// Tutte le pagine della cassa al momento della richiesta: su Cloudflare le pagine statiche
// richiederebbero una cache incrementale (non configurata) e risponderebbero con errore 500
export const dynamic = "force-dynamic";

export default function CassaLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell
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
