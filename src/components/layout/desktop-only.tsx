import { Monitor } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Pagine da usare dal computer (magazzino, produzione, lista della spesa): sul telefono, al posto
 * del contenuto, un avviso con il link alle Statistiche. Dal tablet in su (e in stampa) la pagina è normale.
 * phoneAction: un'azione in più da fare anche dal telefono (es. scaricare la lista della spesa).
 */
export function DesktopOnly({
  children,
  phoneAction,
}: {
  children: ReactNode;
  phoneAction?: ReactNode;
}) {
  return (
    <>
      <div className="max-md:not-print:hidden">{children}</div>
      <div className="flex flex-col items-start gap-4 px-4 py-8 md:hidden print:hidden">
        <Monitor aria-hidden className="size-8 text-muted-foreground" />
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Apri questa pagina dal computer</h1>
          <p className="text-sm text-muted-foreground">
            Magazzino, produzione e lista della spesa sono pensati per lo schermo grande.
          </p>
        </div>
        {phoneAction}
        <Button
          variant="outline"
          className="h-11 w-full"
          nativeButton={false}
          render={<Link href="/statistiche" />}
        >
          Vai alle Statistiche
        </Button>
      </div>
    </>
  );
}
