"use client";

import { CalendarDays, ChartColumn, PackageOpen, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { create } from "zustand";
import type { NavBadges } from "@/lib/nav-badges";
import { cn } from "@/lib/utils";

/**
 * Sezioni: prima la Cassa (la più usata), poi l'evento e il carico dei pezzi; in fondo le
 * statistiche. Le voci figlie stanno in una riga sotto l'intestazione,
 * solo dentro la loro sezione: sotto Cassa le vendite dell'evento (solo con un evento attivo),
 * sotto Magazzino e dati le statistiche, il magazzino, le due produzioni e la lista della spesa. Senza evento
 * attivo Carico e Vendite evento non ci sono; la Cassa serve alle vendite dirette (che si vedono ed eliminano dalle Statistiche).
 */
interface NavChild {
  href: string;
  label: string;
  /** Solo con un evento attivo (altrimenti la voce non c'è) */
  needsEvent?: boolean;
  /** Solo dal tablet in su: sul telefono la pagina mostra l'avviso "apri dal computer" */
  desktopOnly?: boolean;
}

const LINKS = [
  // Senza evento attivo la cassa fa vendite dirette
  {
    href: "/",
    label: "Cassa",
    icon: ShoppingBasket,
    needsEvent: false,
    children: [
      { href: "/", label: "Cassa" },
      { href: "/vendite", label: "Vendite evento", needsEvent: true },
      { href: "/prenotazioni", label: "Prenotazioni" },
    ] as NavChild[],
  },
  { href: "/eventi", label: "Eventi", icon: CalendarDays, needsEvent: false },
  { href: "/carico", label: "Carico", icon: PackageOpen, needsEvent: true },
  // Dati di tutti i mercatini, magazzino e produzione: servono anche senza evento attivo
  {
    href: "/statistiche",
    label: "Magazzino e dati",
    // Sul telefono restano solo le statistiche: magazzino e produzione si usano dal computer
    phoneLabel: "Statistiche",
    icon: ChartColumn,
    needsEvent: false,
    children: [
      { href: "/statistiche", label: "Statistiche" },
      { href: "/magazzino", label: "Magazzino", desktopOnly: true },
      { href: "/produzione/candele", label: "Produzione candele", desktopOnly: true },
      { href: "/produzione/spray", label: "Produzione spray", desktopOnly: true },
      { href: "/lista-spesa", label: "Lista della spesa", desktopOnly: true },
    ] as NavChild[],
  },
] as const;

type Section = (typeof LINKS)[number];

/** Voci figlie visibili della sezione (quelle che chiedono un evento solo con l'evento attivo). */
const visibleChildren = (s: Section, hasEvent: boolean): NavChild[] =>
  "children" in s ? s.children.filter((c) => !c.needsEvent || hasEvent) : [];

/** Sezioni nel menu: quelle che chiedono un evento solo con l'evento attivo. */
const visibleSections = (hasEvent: boolean) => LINKS.filter((s) => !s.needsEvent || hasEvent);

const isActive = (href: string, path: string) =>
  href === "/" ? path === "/" : path.startsWith(href);

/** Sezione accesa: la sua pagina o una delle figlie. */
const sectionHrefs = (s: Section) =>
  "children" in s ? s.children.map((c) => c.href) : [s.href as string];

/**
 * Percorso che decide la voce accesa. Il riepilogo di un evento (`/vendite?evento=…`) si apre da
 * Eventi o dalle Statistiche (`&da=statistiche`): resta accesa la sezione di partenza, non
 * "Vendite evento" (che è l'evento attivo).
 */
function useNavPath(): string {
  const pathname = usePathname();
  const params = useSearchParams();
  if (pathname.startsWith("/vendite") && params.get("evento")) {
    return params.get("da") === "statistiche" ? "/statistiche" : "/eventi";
  }
  return pathname;
}

/**
 * Voce toccata in attesa che la pagina cambi, condivisa da tutte le barre (intestazione, riga
 * delle voci figlie, barra del telefono): così si accendono tutte insieme e nessuna resta indietro.
 */
const usePendingNav = create<{
  pending: { href: string; from: string } | null;
  setPending: (p: { href: string; from: string } | null) => void;
}>((set) => ({ pending: null, setPending: (pending) => set({ pending }) }));

/** Dopo questo tempo la voce toccata non vale più (navigazione annullata o non riuscita). */
const PENDING_MS = 10_000;

/**
 * Voce attiva: quella toccata si accende subito, senza aspettare che la nuova pagina sia
 * caricata (con WooCommerce lento può volerci un secondo e sembrerebbe un tocco a vuoto).
 * Vale finché il percorso non cambia, al massimo 10 secondi; i clic con ⌘/Ctrl/Maiusc (nuova
 * scheda o finestra) e quelli sulla pagina già aperta non cambiano nulla.
 */
function useActiveHref() {
  const path = useNavPath();
  const { pending, setPending } = usePendingNav();
  const target = pending && pending.from === path ? pending.href : null;
  const isOn = (href: string) => (target ? href === target : isActive(href, path));
  return {
    isActive: isOn,
    isSectionActive: (s: Section) => sectionHrefs(s).some(isOn),
    onNavigate: (e: React.MouseEvent, href: string) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (href === path) return;
      const next = { href, from: path };
      setPending(next);
      window.setTimeout(() => {
        if (usePendingNav.getState().pending === next) setPending(null);
      }, PENDING_MS);
    },
  };
}

/** Pallino di avviso accanto a una voce del menu. */
function Dot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-2 shrink-0 rounded-full bg-mattone ring-2 ring-crema", className)}
    />
  );
}

/** Pallino della sezione: il suo o quello di una voce figlia visibile. */
const sectionDot = (s: Section, badges: NavBadges, hasEvent: boolean) =>
  Boolean(badges[s.href]) || visibleChildren(s, hasEvent).some((c) => badges[c.href]);

/** Testo per i lettori di schermo quando una voce ha un avviso. */
const dotLabel = (label: string, on?: boolean) => (on ? `${label} (ci sono avvisi)` : undefined);

/** Sezioni nell'intestazione (dal tablet in su). */
export function MainNav({ hasEvent, badges }: { hasEvent: boolean; badges: NavBadges }) {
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
            aria-label={dotLabel(label, sectionDot(section, badges, hasEvent))}
            onClick={(e) => nav.onNavigate(e, href)}
            className={className}
          >
            <span className="relative">
              <Icon aria-hidden className="size-4" strokeWidth={active ? 2.25 : 2} />
              {sectionDot(section, badges, hasEvent) ? (
                <Dot className="absolute -top-0.5 -right-1" />
              ) : null}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Sul telefono: barra in basso, raggiungibile con il pollice. */
export function MobileNav({ hasEvent, badges }: { hasEvent: boolean; badges: NavBadges }) {
  const nav = useActiveHref();
  const sections = visibleSections(hasEvent);
  return (
    <nav
      aria-label="Sezioni"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-crema/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden print:hidden"
    >
      <ul className={cn("grid h-16 px-1", sections.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {sections.map((section) => {
          const { href, icon: Icon } = section;
          const label = "phoneLabel" in section ? section.phoneLabel : section.label;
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
                aria-label={dotLabel(label, sectionDot(section, badges, hasEvent))}
                onClick={(e) => nav.onNavigate(e, href)}
                className={cn(className, "focus-visible:bg-black/[0.045]")}
              >
                <span className="relative">
                  <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.9} />
                  {sectionDot(section, badges, hasEvent) ? (
                    <Dot className="absolute -top-0.5 -right-1" />
                  ) : null}
                </span>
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
export function SubNav({ hasEvent, badges }: { hasEvent: boolean; badges: NavBadges }) {
  const nav = useActiveHref();
  const section = LINKS.find((s) => nav.isSectionActive(s));
  const children = section ? visibleChildren(section, hasEvent) : [];
  if (children.length < 2) return null;
  // Sul telefono la riga serve solo se restano almeno due voci (globals.css: data-subnav="desktop")
  const phone = children.filter((c) => !c.desktopOnly).length >= 2;
  return (
    <nav
      aria-label={`Pagine di ${section!.label}`}
      data-subnav={phone ? "" : "desktop"}
      className={cn(
        "flex h-9 items-stretch gap-1 overflow-x-auto border-t border-linea/60 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(0.5rem,env(safe-area-inset-left))] sm:px-4",
        !phone && "max-md:hidden",
      )}
    >
      {children.map(({ href, label }) => {
        const active = nav.isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            aria-label={dotLabel(label, badges[href])}
            onClick={(e) => nav.onNavigate(e, href)}
            className={cn(
              "relative flex items-center px-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
              "after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full",
              active
                ? "text-foreground after:bg-antracite"
                : "text-foreground/60 after:bg-transparent hover:text-foreground",
            )}
          >
            {label}
            {badges[href] ? <Dot className="ml-1.5" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}
