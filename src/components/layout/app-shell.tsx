import Link from "next/link";
import { CircleUser, LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { ConnectionStatus } from "./connection-status";
import { LockButton } from "./lock-button";
import { MainNav, MobileNav } from "./main-nav";
import { UserMenu } from "./user-menu";

/**
 * Struttura comune delle pagine della cassa.
 * Dal tablet in su: tutto nell'intestazione. Sul telefono: intestazione compatta (logo, stato,
 * menu dell'operatore) e sezioni in una barra in basso.
 */
export function AppShell({
  eventSlot,
  userName,
  hasEvent,
  children,
}: {
  /** C'è un evento attivo: senza, nel menu funziona solo Eventi */
  hasEvent: boolean;
  /** Evento attivo, mostrato in alto */
  eventSlot?: React.ReactNode;
  /** Operatore collegato */
  userName: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-linea bg-crema/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm print:hidden">
        <div className="flex h-12 items-center gap-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] sm:px-6 md:gap-6">
          <Link href="/" aria-label="Cassa" className="shrink-0 text-antracite">
            <Logo className="h-4" />
          </Link>
          <MainNav hasEvent={hasEvent} />
          <div className="ml-auto flex min-w-0 items-center gap-1 md:gap-3">
            <div className="hidden min-w-0 lg:flex">{eventSlot}</div>
            <ConnectionStatus />
            <div className="hidden items-center gap-3 md:flex">
              <Button
                variant="ghost"
                size="xs"
                className="text-muted-foreground"
                render={<Link href="/account" />}
                nativeButton={false}
              >
                <CircleUser aria-hidden />
                {userName}
              </Button>
              <LockButton />
              <form action={logout}>
                <Button type="submit" variant="ghost" size="xs" className="text-muted-foreground">
                  <LogOut aria-hidden />
                  Esci
                </Button>
              </form>
            </div>
            <div className="md:hidden">
              <UserMenu userName={userName} />
            </div>
          </div>
        </div>
        {/* Evento attivo sotto l'intestazione, finché non c'è spazio accanto */}
        {eventSlot ? (
          <div className="flex h-7 items-center border-t border-linea/60 px-4 text-xs sm:px-6 lg:hidden">
            {eventSlot}
          </div>
        ) : null}
      </header>
      <main className="flex flex-1 flex-col px-4 pt-6 pb-[calc(var(--mobile-nav-h)+1.5rem)] sm:px-6 md:pb-6">
        {children}
      </main>
      <MobileNav hasEvent={hasEvent} />
    </div>
  );
}
