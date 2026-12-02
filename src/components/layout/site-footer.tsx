"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

/** Link rapidi al sito, nell'ordine in cui servono al banco: prima le candele. */
const SITE_LINKS = [
  {
    href: "https://www.cera-persa.it/categoria-prodotto/candele-di-soia/",
    label: "Candele di soia",
  },
  { href: "https://www.cera-persa.it/categoria-prodotto/home-spray/", label: "Home spray" },
  { href: "https://www.cera-persa.it/calendario-eventi/", label: "Calendario eventi" },
];

/**
 * Barra in fondo: logo e link al sito (sempre in una nuova scheda).
 * Dal tablet: una riga, link a destra. Sul telefono: logo sopra e link come pillole da toccare.
 * `inline`: versione dentro la colonna dei prodotti della cassa sul telefono, dove la pagina
 * non scorre (la cassa occupa tutto lo schermo).
 */
export function SiteFooter({
  inline = false,
  className,
}: {
  inline?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  // Cassa sul telefono: il footer sta in fondo all'elenco dei prodotti, non sotto la pagina
  const hiddenOnPhone = !inline && pathname === "/";
  return (
    <footer
      className={cn(
        "shrink-0 border-t border-linea bg-crema print:hidden",
        hiddenOnPhone && "max-md:hidden",
        !inline && "md:h-(--footer-h)",
        className,
      )}
    >
      <div className="flex h-full flex-col gap-3 px-4 py-4 sm:px-6 md:flex-row md:items-center md:gap-6 md:py-0">
        <Link
          href="/"
          aria-label="Cerapersa – Cassa"
          className="shrink-0 self-start text-antracite md:self-auto"
        >
          <Logo className="h-4" />
        </Link>
        <nav aria-label="Sito Cerapersa" className="md:ml-auto">
          <ul className="flex flex-wrap gap-2 md:flex-nowrap md:gap-5">
            {SITE_LINKS.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-9 items-center rounded-full border border-linea bg-card px-3.5 text-sm font-medium text-foreground/80 transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:h-auto md:rounded-none md:border-0 md:bg-transparent md:px-0 md:font-normal md:text-muted-foreground md:hover:text-foreground"
                >
                  {l.label}
                  <span className="sr-only"> (si apre in una nuova scheda)</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
