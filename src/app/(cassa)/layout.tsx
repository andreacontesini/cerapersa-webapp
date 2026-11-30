import { Suspense } from "react";
import { ActiveEventLabel } from "@/components/layout/active-event-label";
import { AppShell } from "@/components/layout/app-shell";

export default function CassaLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell
      eventSlot={
        <Suspense fallback={<span className="text-sm text-muted-foreground">Evento…</span>}>
          <ActiveEventLabel />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
