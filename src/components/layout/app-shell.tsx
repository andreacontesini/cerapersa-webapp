import Link from "next/link";
import { CircleUser, LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { ConnectionStatus } from "./connection-status";
import { LockButton } from "./lock-button";
import { MainNav } from "./main-nav";

/** Struttura comune delle pagine della cassa. */
export function AppShell({
  eventSlot,
  userName,
  children,
}: {
  /** Operatore collegato */
  userName: string;
  /** Evento attivo, mostrato in alto */
  eventSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-linea bg-crema/95 backdrop-blur-sm print:hidden">
        <div className="flex h-12 items-center gap-8 px-4 sm:px-6">
          <Link href="/" aria-label="Cassa" className="shrink-0 text-antracite">
            <Logo className="h-4" />
          </Link>
          <MainNav />
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <div className="hidden min-w-0 md:flex">{eventSlot}</div>
            <ConnectionStatus />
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
        </div>
      </header>
      <main className="flex flex-1 flex-col px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
