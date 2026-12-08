"use client";

import { retryWhileBusy } from "@/components/busy-retry";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { closeEvent } from "./actions";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

export function CloseEvent({
  eventName,
  remaining,
  summary,
}: {
  eventName: string;
  remaining: { id: number; name: string; eventStock: number }[];
  summary: { salesCount: number; income: number; spent: number; net: number };
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const pieces = remaining.reduce((a, r) => a + r.eventStock, 0);

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await retryWhileBusy(() =>
        withProgress("Chiusura evento", EXPECTED_MS.closeEvent, () => closeEvent()),
      );
      if (res.error) {
        setError(res.error);
        return;
      }
      toast.success(`Evento "${eventName}" chiuso`);
    });
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5 print:hidden">
      <div className="flex flex-col gap-1">
        <h2 className="text-md font-semibold">Fine evento</h2>
        <p className="text-sm text-muted-foreground">
          Chiudendo l&apos;evento, i pezzi rimasti tornano nel magazzino di casa. Il totale su
          WooCommerce non cambia.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-md bg-muted px-4 py-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Vendite</dt>
          <dd className="font-semibold tabular-nums">{summary.salesCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Incassato</dt>
          <dd className="font-semibold tabular-nums">{formatEuro(summary.income)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Spese</dt>
          <dd className="font-semibold tabular-nums">{formatEuro(summary.spent)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Netto</dt>
          <dd className={cn("font-semibold tabular-nums", summary.net < 0 && "text-mattone")}>
            {formatEuro(summary.net)}
          </dd>
        </div>
      </dl>
      <Link
        href="/vendite"
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Vedi il riepilogo completo (incassi, spese, prodotti venduti)
      </Link>
      {!confirming ? (
        <div>
          <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
            Chiudi evento
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-md bg-muted p-4">
          {remaining.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="font-medium">
                Da riportare a casa: {pieces} {pieces === 1 ? "pezzo" : "pezzi"}
              </p>
              <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {remaining.map((r) => (
                  <li key={r.id} className="flex justify-between gap-4">
                    <span>{r.name}</span>
                    <span className="font-medium">{r.eventStock}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p>Al banco non è rimasto nessun pezzo.</p>
          )}
          {error ? (
            <p role="alert" className="text-mattone">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button variant="destructive" onClick={confirm} disabled={pending}>
              {pending ? "Chiusura in corso…" : `Chiudi "${eventName}"`}
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
              Annulla
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
