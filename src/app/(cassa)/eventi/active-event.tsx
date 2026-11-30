"use client";

import { MapPin } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { EventForm } from "./event-form";

export function ActiveEvent({
  event,
  longDate,
}: {
  event: { id: string; name: string; date: string; location: string | null };
  longDate: string;
}) {
  const [editing, setEditing] = useState(false);
  const stopEditing = useCallback(() => setEditing(false), []);

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-5">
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
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Modifica
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Le vendite vengono registrate su questo evento. A fine giornata lo chiudi dalla pagina
            Carico: resterà tra gli eventi conclusi con il suo bilancio.
          </p>
        </>
      )}
    </section>
  );
}
