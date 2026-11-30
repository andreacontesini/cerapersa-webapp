"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { CpEvent } from "@/lib/catalog";
import { repairEvent, type EventFormState } from "./actions";

export function RepairEvent({ events }: { events: (CpEvent & { longDate: string })[] }) {
  const [state, action, pending] = useActionState<EventFormState, FormData>(repairEvent, {});
  return (
    <section
      role="alert"
      className="flex flex-col gap-4 rounded-2xl border border-ambra/30 bg-ambra-chiara p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">I prodotti riportano eventi diversi</h2>
        <p>
          Probabilmente un salvataggio si è interrotto a metà. Scegli l&apos;evento giusto: verrà
          scritto su tutti i prodotti della cassa.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {events.map((e) => (
          <li
            key={e.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3"
          >
            <span>
              <span className="font-medium">{e.name}</span>
              <span className="text-muted-foreground">, {e.longDate}</span>
            </span>
            <form action={action}>
              <input type="hidden" name="eventId" value={e.id} />
              <Button type="submit" size="sm" disabled={pending}>
                Usa questo evento
              </Button>
            </form>
          </li>
        ))}
      </ul>
      {state.error ? <p className="text-sm text-mattone">{state.error}</p> : null}
    </section>
  );
}
