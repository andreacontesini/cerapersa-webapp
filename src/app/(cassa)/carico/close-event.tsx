"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { closeEvent } from "./actions";

export function CloseEvent({
  eventName,
  remaining,
}: {
  eventName: string;
  remaining: { id: number; name: string; eventStock: number }[];
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const pieces = remaining.reduce((a, r) => a + r.eventStock, 0);

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await closeEvent();
      if (res.error) {
        setError(res.error);
        return;
      }
      toast.success(`Evento "${eventName}" chiuso`);
    });
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-linea bg-card p-6 print:hidden">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Fine evento</h2>
        <p className="text-muted-foreground">
          Chiudendo l&apos;evento, i pezzi rimasti tornano nel magazzino di casa. Il totale su
          WooCommerce non cambia.
        </p>
      </div>

      {!confirming ? (
        <div>
          <Button variant="outline" onClick={() => setConfirming(true)}>
            Chiudi evento
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-xl bg-muted p-4">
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
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
              Annulla
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
