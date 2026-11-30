"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Cassa" },
  { href: "/carico", label: "Carico" },
  { href: "/vendite", label: "Vendite" },
  { href: "/eventi", label: "Eventi" },
] as const;

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Sezioni" className="flex h-full items-stretch gap-1">
      {LINKS.map(({ href, label }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center rounded-md px-3 text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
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
