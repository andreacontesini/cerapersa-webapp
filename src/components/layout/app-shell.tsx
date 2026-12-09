import { LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { ConnectionStatus } from "./connection-status";
import { LockButton } from "./lock-button";
import type { NavBadges } from "@/lib/nav-badges";
import { MainNav, MobileNav, SubNav } from "./main-nav";
import { ScrollToTop } from "./scroll-to-top";
import { SiteFooter } from "./site-footer";
import { UserMenu } from "./user-menu";

/**
 * Struttura comune delle pagine della cassa.
 * Dal tablet in su: sezioni e operatore nell'intestazione. Sul telefono: intestazione compatta
 * (evento, stato, menu dell'operatore) e sezioni in una barra in basso.
 * Logo e link al sito nel footer.
 */
export function AppShell({
  eventSlot,
  userName,
  hasEvent,
  badges,
  recentErrors,
  children,
}: {
  /** Pallini di avviso sulle voci del menu */
  badges: NavBadges;
  /** Errori nel registro nelle ultime 24 ore (pallino rosso sul menu dell'operatore) */
  recentErrors: number;
  /** C'è un evento attivo: senza, nel menu funziona solo Eventi */
  hasEvent: boolean;
  /** Evento attivo, mostrato in alto */
  eventSlot?: React.ReactNode;
  /** Operatore collegato */
  userName: string;
  children: React.ReactNode;
}) {
  return (
    // In fondo, sul telefono, lo spazio della barra delle sezioni (fissa)
    <div className="flex min-h-full flex-1 flex-col pb-(--mobile-nav-h)">
      <header className="sticky top-0 z-30 border-b border-linea bg-crema/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm print:hidden">
        <div className="flex h-12 items-center gap-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] sm:px-6 md:gap-6">
          {/* Telefono: al posto del logo, l'evento attivo */}
          <div className="flex min-w-0 flex-1 md:hidden">{eventSlot}</div>
          <MainNav hasEvent={hasEvent} badges={badges} />
          <div className="flex min-w-0 items-center gap-1 md:ml-auto md:gap-3">
            <div className="hidden min-w-0 lg:flex">{eventSlot}</div>
            <ConnectionStatus />
            <div className="hidden items-center gap-3 md:flex">
              <UserMenu userName={userName} recentErrors={recentErrors} variant="desktop" />
              <LockButton />
              <form action={logout}>
                <Button type="submit" variant="ghost" size="xs" className="text-muted-foreground">
                  <LogOut aria-hidden />
                  Esci
                </Button>
              </form>
            </div>
            <div className="md:hidden">
              <UserMenu userName={userName} recentErrors={recentErrors} variant="mobile" />
            </div>
          </div>
        </div>
        {/* Tablet: l'evento non sta accanto alle sezioni, va in una riga sotto */}
        {eventSlot ? (
          <div className="hidden h-7 items-center border-t border-linea/60 px-6 text-xs md:flex lg:hidden">
            {eventSlot}
          </div>
        ) : null}
        {/* Voci figlie della sezione aperta (Cassa: vendite dell'evento; Statistiche: margini e produzione) */}
        <SubNav hasEvent={hasEvent} badges={badges} />
      </header>
      <ScrollToTop />
      <main data-app-page className="flex flex-1 flex-col px-4 py-6 sm:px-6">
        {children}
      </main>
      <SiteFooter />
      <MobileNav hasEvent={hasEvent} badges={badges} />
    </div>
  );
}
