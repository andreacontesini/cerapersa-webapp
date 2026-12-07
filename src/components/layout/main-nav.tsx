"use client";

import { CalendarDays, ChartColumn, PackageOpen, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Sezioni nell'ordine in cui si usano a un mercatino: prima l'evento, poi il carico dei pezzi e
 * la cassa; in fondo le statistiche. Le voci figlie stanno in una riga sotto l'intestazione,
 * solo dentro la loro sezione: sotto Cassa le vendite dell'evento (solo con un evento attivo),
 * sotto Statistiche i costi di produzione. Senza evento attivo Carico e Vendite evento non ci
 * sono; la Cassa serve alle vendite dirette (che si vedono ed eliminano dalle Statistiche).
 */
interface NavChild {
  href: string;
  label: string;
  /** Solo con un evento attivo (altrimenti la voce non c'è) */
  needsEvent?: boolean;
}

const LINKS = [
  { href: "/eventi", label: "Eventi", icon: CalendarDays, needsEvent: false },
  { href: "/carico", label: "Carico", icon: PackageOpen, needsEvent: true },
  // Senza evento attivo la cassa fa vendite dirette
  {
    href: "/",
    label: "Cassa",
    icon: ShoppingBasket,
    needsEvent: false,
    children: [
      { href: "/", label: "Cassa" },
      { href: "/vendite", label: "Vendite evento", needsEvent: true },
    ] as NavChild[],
  },
  // Dati di tutti i mercatini e costi di produzione: servono anche senza evento attivo
  {
    href: "/statistiche",
    label: "Statistiche",
    icon: ChartColumn,
    needsEvent: false,
    children: [
      { href: "/statistiche", label: "Statistiche" },
      { href: "/costi", label: "Costi" },
    ] as NavChild[],
  },
] as const;

type Section = (typeof LINKS)[number];

/** Voci figlie visibili della sezione (quelle che chiedono un evento solo con l'evento attivo). */
const visibleChildren = (s: Section, hasEvent: boolean): NavChild[] =>
  "children" in s ? s.children.filter((c) => !c.needsEvent || hasEvent) : [];

/** Sezioni nel menu: quelle che chiedono un evento solo con l'evento attivo. */
const visibleSections = (hasEvent: boolean) => LINKS.filter((s) => !s.needsEvent || hasEvent);

const isActive = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);

/** Sezione accesa: la sua pagina o una delle figlie. */
const sectionHrefs = (s: Section) =>
  "children" in s ? s.children.map((c) => c.href) : [s.href as string];

/**
 * Voce attiva: quella toccata si accende subito, senza aspettare che la nuova pagina sia
 * caricata (con WooCommerce lento può volerci un secondo e sembrerebbe un tocco a vuoto).
 */
function useActiveHref() {
  const pathname = usePathname();
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  // finché la pagina non cambia vale la voce toccata, poi di nuovo il percorso attuale
  const target = pending && pending.from === pathname ? pending.href : null;
  const isOn = (href: string) => (target ? href === target : isActive(href, pathname));
  return {
    isActive: isOn,
    isSectionActive: (s: Section) => sectionHrefs(s).some(isOn),
    onNavigate: (href: string) => setPending({ href, from: pathname }),
  };
}

/** Sezioni nell'intestazione (dal tablet in su). */
export function MainNav({ hasEvent }: { hasEvent: boolean }) {
  const nav = useActiveHref();
  return (
    <nav aria-label="Sezioni" className="hidden self-stretch md:flex md:gap-1 lg:gap-2">
      {visibleSections(hasEvent).map((section) => {
        const { href, label, icon: Icon } = section;
        const active = nav.isSectionActive(section);
        // Scheda: testo scuro e linea sottile sul bordo dell'intestazione, niente riempimento.
        // Stesso peso del carattere per tutte le voci: niente spostamenti al cambio di pagina.
        const className = cn(
          "relative flex items-center gap-2 px-2.5 text-base font-medium transition-colors duration-150 outline-none focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
          "after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full after:transition-colors after:duration-150",
          active
            ? "text-foreground after:bg-antracite"
            : "text-foreground/60 after:bg-transparent hover:text-foreground hover:after:bg-linea",
        );
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            onClick={() => nav.onNavigate(href)}
            className={className}
          >
            <Icon aria-hidden className="size-4" strokeWidth={active ? 2.25 : 2} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Sul telefono: barra in basso, raggiungibile con il pollice. */
export function MobileNav({ hasEvent }: { hasEvent: boolean }) {
  const nav = useActiveHref();
  const sections = visibleSections(hasEvent);
  return (
    <nav
      aria-label="Sezioni"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-crema/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden print:hidden"
    >
      <ul className={cn("grid h-16 px-1", sections.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {sections.map((section) => {
          const { href, label, icon: Icon } = section;
          const active = nav.isSectionActive(section);
          // Voce attiva: icona e testo scuri e una breve linea sul bordo superiore della barra
          const className = cn(
            "relative flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium outline-none",
            "before:absolute before:top-[-1px] before:left-1/2 before:h-0.5 before:w-8 before:-translate-x-1/2 before:rounded-full",
            active ? "text-foreground before:bg-antracite" : "text-foreground/55",
          );
          return (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => nav.onNavigate(href)}
                className={cn(className, "focus-visible:bg-black/[0.045]")}
              >
                <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.9} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Voci figlie della sezione aperta, in una riga sotto l'intestazione (su tutti gli schermi).
 * Con la riga presente l'intestazione è più alta: `data-subnav` aggiorna --header-h (globals.css).
 */
export function SubNav({ hasEvent }: { hasEvent: boolean }) {
  const nav = useActiveHref();
  const section = LINKS.find((s) => nav.isSectionActive(s));
  const children = section ? visibleChildren(section, hasEvent) : [];
  if (children.length < 2) return null;
  return (
    <nav
      aria-label={`Pagine di ${section!.label}`}
      data-subnav
      className="flex h-9 items-stretch gap-1 overflow-x-auto border-t border-linea/60 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(0.5rem,env(safe-area-inset-left))] sm:px-4"
    >
      {children.map(({ href, label }) => {
        const active = nav.isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            onClick={() => nav.onNavigate(href)}
            className={cn(
              "relative flex items-center px-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
              "after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full",
              active
                ? "text-foreground after:bg-antracite"
                : "text-foreground/60 after:bg-transparent hover:text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
