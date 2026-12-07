"use client";

import {
  Calculator,
  CalendarDays,
  ChartColumn,
  PackageOpen,
  ReceiptText,
  ShoppingBasket,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Sezioni nell'ordine in cui si usano a un mercatino: prima l'evento, poi il carico dei pezzi,
 * la cassa e infine le vendite; in fondo le statistiche di tutti i mercatini e i costi di produzione.
 * Senza un evento attivo il Carico resta visibile ma spento; Cassa e Vendite servono alle vendite
 * dirette.
 */
const LINKS = [
  { href: "/eventi", label: "Eventi", icon: CalendarDays, needsEvent: false },
  { href: "/carico", label: "Carico", icon: PackageOpen, needsEvent: true },
  // Senza evento attivo la cassa fa vendite dirette
  { href: "/", label: "Cassa", icon: ShoppingBasket, needsEvent: false },
  // Senza evento attivo: le vendite dirette dell'anno
  { href: "/vendite", label: "Vendite", icon: ReceiptText, needsEvent: false },
  // Dati di tutti i mercatini: servono anche senza evento attivo
  { href: "/statistiche", label: "Statistiche", icon: ChartColumn, needsEvent: false },
  // Costi di produzione e prezzi consigliati: non dipendono da un evento
  { href: "/costi", label: "Costi", icon: Calculator, needsEvent: false },
] as const;

const DISABLED_HINT = "Attiva prima un evento dalla pagina Eventi";

const isActive = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);

/**
 * Voce attiva: quella toccata si accende subito, senza aspettare che la nuova pagina sia
 * caricata (con WooCommerce lento può volerci un secondo e sembrerebbe un tocco a vuoto).
 */
function useActiveHref() {
  const pathname = usePathname();
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  // finché la pagina non cambia vale la voce toccata, poi di nuovo il percorso attuale
  const target = pending && pending.from === pathname ? pending.href : null;
  return {
    isActive: (href: string) => (target ? href === target : isActive(href, pathname)),
    onNavigate: (href: string) => setPending({ href, from: pathname }),
  };
}

/** Sezioni nell'intestazione (dal tablet in su). */
export function MainNav({ hasEvent }: { hasEvent: boolean }) {
  const nav = useActiveHref();
  return (
    <nav aria-label="Sezioni" className="hidden self-stretch md:flex md:gap-1 lg:gap-2">
      {LINKS.map(({ href, label, icon: Icon, needsEvent }) => {
        const active = nav.isActive(href);
        const disabled = needsEvent && !hasEvent;
        // Scheda: testo scuro e linea sottile sul bordo dell'intestazione, niente riempimento.
        // Stesso peso del carattere per tutte le voci: niente spostamenti al cambio di pagina.
        const className = cn(
          "relative flex items-center gap-2 px-2.5 text-base font-medium transition-colors duration-150 outline-none focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
          "after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full after:transition-colors after:duration-150",
          active
            ? "text-foreground after:bg-antracite"
            : "text-foreground/60 after:bg-transparent hover:text-foreground hover:after:bg-linea",
          disabled && "pointer-events-none text-muted-foreground/45",
        );
        const content = (
          <>
            <Icon aria-hidden className="size-4" strokeWidth={active ? 2.25 : 2} />
            {label}
          </>
        );
        return disabled ? (
          <span key={href} aria-disabled="true" title={DISABLED_HINT} className={className}>
            {content}
          </span>
        ) : (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            onClick={() => nav.onNavigate(href)}
            className={className}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}

/** Sul telefono: barra in basso, raggiungibile con il pollice. */
export function MobileNav({ hasEvent }: { hasEvent: boolean }) {
  const nav = useActiveHref();
  return (
    <nav
      aria-label="Sezioni"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-crema/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden print:hidden"
    >
      <ul className="grid h-16 grid-cols-6 px-1">
        {LINKS.map(({ href, label, icon: Icon, needsEvent }) => {
          const active = nav.isActive(href);
          const disabled = needsEvent && !hasEvent;
          // Voce attiva: icona e testo scuri e una breve linea sul bordo superiore della barra
          const className = cn(
            "relative flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium outline-none",
            "before:absolute before:top-[-1px] before:left-1/2 before:h-0.5 before:w-8 before:-translate-x-1/2 before:rounded-full",
            active ? "text-foreground before:bg-antracite" : "text-foreground/55",
            disabled && "text-muted-foreground/45",
          );
          const content = (
            <>
              <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.9} />
              {label}
            </>
          );
          return (
            <li key={href} className="flex">
              {disabled ? (
                <span aria-disabled="true" title={DISABLED_HINT} className={className}>
                  {content}
                </span>
              ) : (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => nav.onNavigate(href)}
                  className={cn(className, "focus-visible:bg-black/[0.045]")}
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
