"use client";

import { MapPin } from "lucide-react";
import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { withProgress } from "@/components/progress-toast";
import { Button } from "@/components/ui/button";
import { EXPECTED_MS } from "@/lib/progress";
import { deactivateEventAction } from "./actions";
import { EventForm } from "./event-form";

export function ActiveEvent({
  event,
  longDate,
  canDeactivate,
  loadedPieces,
}: {
  event: { id: string; name: string; date: string; location: string | null };
  longDate: string;
  /** Nessuna vendita valida: l'evento non è ancora iniziato */
  canDeactivate: boolean;
  /** Pezzi caricati al banco, che la disattivazione azzera */
  loadedPieces: number;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const stopEditing = useCallback(() => setEditing(false), []);

  const deactivate = () =>
    startTransition(async () => {
      const res = await withProgress("Disattivazione evento", EXPECTED_MS.deactivateEvent, () =>
        deactivateEventAction(event.id),
      );
      if (res.error) {
        toast.error(res.error);
        return;
      }
      setConfirming(false);
      toast.success(`${event.name} è tornato tra i prossimi eventi`);
    });

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      {editing ? (
        <EventForm
          mode="edit"
          id={event.id}
          defaultName={event.name}
          defaultDate={event.date}
          defaultLocation={event.location ?? ""}
          onDone={stopEditing}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-medium text-salvia-scura">Evento attivo</p>
              <h2 className="text-2xl font-semibold">{event.name}</h2>
              <p className="text-sm text-muted-foreground first-letter:uppercase">{longDate}</p>
              {event.location ? (
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin aria-hidden className="size-3.5" />
                  {event.location}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {canDeactivate ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending || confirming}
                  onClick={() => setConfirming(true)}
                >
                  Disattiva
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => setEditing(true)}
              >
                Modifica
              </Button>
            </div>
          </div>
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-mattone-chiaro px-4 py-3 text-sm">
              <span className="flex-1">
                Riportare {event.name} tra i prossimi eventi?{" "}
                {loadedPieces > 0
                  ? `Il carico viene svuotato (${loadedPieces} ${loadedPieces === 1 ? "pezzo" : "pezzi"} al banco).`
                  : "Non ci sono pezzi caricati."}{" "}
                Le giacenze su WooCommerce non cambiano.
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                No, resta attivo
              </Button>
              <Button size="sm" variant="destructive" disabled={pending} onClick={deactivate}>
                {pending ? "Disattivazione…" : "Sì, disattiva"}
              </Button>
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Le vendite vengono registrate su questo evento. A fine giornata lo chiudi dalla pagina
            Carico: resterà tra gli eventi conclusi con il suo bilancio.
            {canDeactivate
              ? " Finché non ci sono vendite puoi disattivarlo: torna tra i prossimi e il carico si svuota."
              : null}
          </p>
        </>
      )}
    </section>
  );
}
