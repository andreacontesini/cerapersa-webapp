"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { deleteClosedEventAction } from "./actions";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

export interface ClosedEventView {
  id: string;
  name: string;
  /** Data per esteso e luogo, già formattati */
  subtitle: string;
  salesCount: number;
  income: number;
  net: number;
}

/** Eventi conclusi: bilancio, riepilogo ed eliminazione dallo storico. */
export function ClosedEvents({ events }: { events: ClosedEventView[] }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const visible = events.filter((e) => !removed.includes(e.id));
  if (visible.length === 0) return null;

  const remove = (e: ClosedEventView) =>
    startTransition(async () => {
      const res = await withProgress("Eliminazione dallo storico", EXPECTED_MS.deleteEvent, () =>
        deleteClosedEventAction(e.id),
      );
      if (res.error) {
        toast.error(res.error);
        return;
      }
      setRemoved((r) => [...r, e.id]);
      setConfirming(null);
      toast.success(`${e.name} eliminato dallo storico`);
      router.refresh();
    });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Eventi conclusi</h2>
      <div className="overflow-x-auto rounded-lg border border-linea bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pl-4 font-normal">
                Evento
              </th>
              {/* Telefono: Vendite e Incassato vanno sotto il nome (le colonne non ci stanno) */}
              <th scope="col" className="hidden w-20 py-2 text-right font-normal sm:table-cell">
                Vendite
              </th>
              <th scope="col" className="hidden w-28 py-2 text-right font-normal sm:table-cell">
                Incassato
              </th>
              <th scope="col" className="w-24 py-2 text-right font-normal sm:w-28">
                Netto
              </th>
              <th scope="col" className="w-12 py-2 pr-2 sm:w-36">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {visible.map((e) => (
              <Fragment key={e.id}>
                <tr>
                  <td className="py-2.5 pr-2 pl-4 align-top">
                    <p className="font-medium">{e.name}</p>
                    <p className="text-xs text-muted-foreground first-letter:uppercase">
                      {e.subtitle}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums sm:hidden">
                      {e.salesCount} {e.salesCount === 1 ? "vendita" : "vendite"} · incassato{" "}
                      {formatEuro(e.income)}
                    </p>
                    <Link
                      href={`/vendite?evento=${encodeURIComponent(e.id)}`}
                      className="mt-1.5 inline-flex h-9 items-center rounded-md border border-input bg-white px-3 text-sm font-medium sm:hidden"
                    >
                      Riepilogo
                    </Link>
                  </td>
                  <td className="hidden py-2.5 text-right tabular-nums sm:table-cell">
                    {e.salesCount}
                  </td>
                  <td className="hidden py-2.5 text-right tabular-nums sm:table-cell">
                    {formatEuro(e.income)}
                  </td>
                  <td
                    className={cn(
                      "py-2.5 text-right font-medium tabular-nums",
                      e.net < 0 && "text-mattone",
                    )}
                  >
                    {formatEuro(e.net)}
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/vendite?evento=${encodeURIComponent(e.id)}`}
                        className="hidden px-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:inline"
                      >
                        Riepilogo
                      </Link>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Altre azioni per ${e.name}`}
                              disabled={pending}
                            />
                          }
                        >
                          <MoreHorizontal aria-hidden />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-44">
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setConfirming(e.id)}
                          >
                            Elimina dallo storico…
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
                {confirming === e.id ? (
                  <tr className="bg-mattone-chiaro">
                    <td colSpan={5} className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex-1">
                          Eliminare {e.name} con {e.salesCount}{" "}
                          {e.salesCount === 1 ? "vendita" : "vendite"}, spese e bilancio? Non si può
                          annullare. Le giacenze su WooCommerce non cambiano.
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => setConfirming(null)}
                        >
                          No, tienilo
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={pending}
                          onClick={() => remove(e)}
                        >
                          {pending ? "Eliminazione…" : "Sì, elimina"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
