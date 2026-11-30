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
              "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 relative flex items-center rounded-md px-3 text-[15px] font-medium transition-colors focus-visible:ring-3 focus-visible:outline-none",
              active &&
                "text-foreground after:bg-salvia-scura after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
