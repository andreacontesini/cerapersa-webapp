"use client";

import { CalendarDays, PackageOpen, ReceiptText, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Cassa", icon: ShoppingBasket },
  { href: "/carico", label: "Carico", icon: PackageOpen },
  { href: "/vendite", label: "Vendite", icon: ReceiptText },
  { href: "/eventi", label: "Eventi", icon: CalendarDays },
] as const;

const isActive = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);

/** Sezioni nell'intestazione (dal tablet in su). */
export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Sezioni" className="hidden h-full items-stretch gap-1 md:flex">
      {LINKS.map(({ href, label }) => {
        const active = isActive(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center rounded-md px-3 text-base font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              active &&
                "text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:bg-salvia-scura",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Sul telefono: barra in basso, raggiungibile con il pollice. */
export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Sezioni"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-crema/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden print:hidden"
    >
      <ul className="grid h-14 grid-cols-4">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href, pathname);
          return (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors outline-none focus-visible:bg-black/[0.045]",
                  active && "text-foreground",
                )}
              >
                <Icon
                  aria-hidden
                  className={cn("size-5", active && "text-salvia-scura")}
                  strokeWidth={active ? 2.25 : 1.75}
                />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
