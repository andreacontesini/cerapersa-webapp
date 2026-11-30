import Link from "next/link";
import { LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { ConnectionStatus } from "./connection-status";
import { MainNav } from "./main-nav";

/** Struttura comune delle pagine della cassa. */
export function AppShell({
  eventName,
  children,
}: {
  /** Evento attivo, mostrato in alto (arriva allo Step 4) */
  eventName?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-linea bg-crema/95 sticky top-0 z-30 border-b backdrop-blur-sm">
        <div className="flex h-16 items-center gap-6 px-4 sm:px-6">
          <Link href="/" aria-label="Cassa" className="text-antracite shrink-0">
            <Logo className="h-5" />
          </Link>
          <MainNav />
          <div className="ml-auto flex min-w-0 items-center gap-4">
            <p className="text-muted-foreground hidden min-w-0 truncate text-sm md:block">
              {eventName ? (
                <>
                  Evento: <span className="text-foreground font-medium">{eventName}</span>
                </>
              ) : (
                "Nessun evento attivo"
              )}
            </p>
            <ConnectionStatus />
            <form action={logout}>
              <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
                <LogOut aria-hidden />
                Esci
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="flex flex-1 flex-col px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
