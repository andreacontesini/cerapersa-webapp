"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import type { CpEvent } from "@/lib/catalog";
import { EventForm } from "./event-form";

export function ActiveEvent({ event, longDate }: { event: CpEvent; longDate: string }) {
  const [editing, setEditing] = useState(false);
  const stopEditing = useCallback(() => setEditing(false), []);

  return (
    <section className="flex flex-col gap-5 rounded-lg border border-linea bg-card p-5">
      {editing ? (
        <EventForm
          mode="edit"
          defaultName={event.name}
          defaultDate={event.date}
          onDone={stopEditing}
        />
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-salvia-scura">Evento attivo</p>
            <h2 className="text-2xl font-semibold">{event.name}</h2>
            <p className="text-sm text-muted-foreground first-letter:uppercase">{longDate}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Modifica nome o data
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Le vendite di questo evento verranno registrate con il suo nome. A fine giornata lo
            chiuderai dalla pagina Carico.
          </p>
        </>
      )}
    </section>
  );
}
