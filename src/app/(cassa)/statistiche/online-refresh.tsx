"use client";

import { LoaderCircle, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { withProgress } from "@/components/progress-toast";
import { Button } from "@/components/ui/button";
import { EXPECTED_MS } from "@/lib/progress";
import { refreshOnlineAction } from "./actions";

/**
 * Stato dei dati del negozio online: quando sono stati letti da WooCommerce e, se la copia
 * manca o ha più di una settimana, il rinnovo automatico con l'avviso di cosa sta succedendo.
 * La riga ha sempre la stessa altezza: niente spostamenti della pagina.
 */
export function OnlineRefresh({
  needsRefresh,
  updatedText,
}: {
  needsRefresh: boolean;
  /** "3 dic alle 10:12", già formattato; null se non c'è ancora una copia */
  updatedText: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const run = () => {
    setError(null);
    startTransition(async () => {
      const res = await withProgress(
        "Recupero gli ordini da WooCommerce",
        EXPECTED_MS.onlineStats,
        () => refreshOnlineAction(),
      );
      if (res.error) {
        setError(res.error);
        toast.error(`WooCommerce non risponde: ${res.error}`);
      }
    });
  };

  useEffect(() => {
    // Una volta sola per pagina (anche col doppio avvio di React in sviluppo)
    if (needsRefresh && !started.current) {
      started.current = true;
      run();
    }
  }, [needsRefresh]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-linea bg-card px-4 py-2 text-sm"
    >
      {pending ? (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <LoaderCircle
            aria-hidden
            className="size-4 shrink-0 animate-spin text-muted-foreground"
          />
          Recupero gli ordini del negozio online da WooCommerce…
        </span>
      ) : error ? (
        <span className="min-w-0 flex-1 text-mattone">Negozio online non aggiornato: {error}</span>
      ) : (
        <span className="min-w-0 flex-1 text-muted-foreground">
          {updatedText
            ? `Negozio online aggiornato il ${updatedText} · si aggiorna da solo ogni settimana`
            : "Negozio online non ancora letto da WooCommerce"}
        </span>
      )}
      <Button
        variant="outline"
        size="sm"
        className="min-w-32 max-sm:h-10"
        disabled={pending}
        onClick={run}
      >
        <RefreshCw aria-hidden className={pending ? "animate-spin" : undefined} />
        {error ? "Riprova" : "Aggiorna ora"}
      </Button>
    </div>
  );
}
