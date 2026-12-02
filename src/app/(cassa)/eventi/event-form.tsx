"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createEvent, updateEvent, type EventFormState } from "./actions";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

export function EventForm({
  mode,
  id,
  defaultName = "",
  defaultDate,
  defaultLocation = "",
  canActivate = false,
  onDone,
}: {
  mode: "create" | "edit";
  id?: string;
  defaultName?: string;
  defaultDate: string;
  defaultLocation?: string;
  /** Solo in creazione: mostra anche "Crea e attiva" */
  canActivate?: boolean;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<EventFormState, FormData>(
    (prev, formData) =>
      withProgress(
        mode === "create" ? "Salvataggio evento" : "Aggiornamento evento",
        formData.get("intent") === "activate" ? EXPECTED_MS.activateEvent : EXPECTED_MS.saveEvent,
        () => (mode === "create" ? createEvent : updateEvent)(prev, formData),
      ),
    {},
  );

  useEffect(() => {
    if (!state.ok) return;
    toast.success(mode === "create" ? "Evento salvato" : "Evento aggiornato");
    onDone?.();
  }, [state, mode, onDone]);

  const fieldError = (k: "name" | "date" | "location") =>
    state.fieldErrors?.[k] ? <p className="text-xs text-mattone">{state.fieldErrors[k]}</p> : null;

  return (
    <form action={action} className="flex flex-col gap-4" key={state.ok ? "reset" : "form"}>
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`event-name-${id ?? "new"}`}>Nome del mercatino</Label>
          <Input
            id={`event-name-${id ?? "new"}`}
            name="name"
            defaultValue={defaultName}
            placeholder="Mercatino di Natale"
            maxLength={80}
            required
            aria-invalid={state.fieldErrors?.name ? true : undefined}
          />
          {fieldError("name")}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`event-date-${id ?? "new"}`}>Data</Label>
          <Input
            id={`event-date-${id ?? "new"}`}
            name="date"
            type="date"
            defaultValue={defaultDate}
            required
            aria-invalid={state.fieldErrors?.date ? true : undefined}
          />
          {fieldError("date")}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`event-location-${id ?? "new"}`}>
          Luogo <span className="font-normal text-muted-foreground">(facoltativo)</span>
        </Label>
        <Input
          id={`event-location-${id ?? "new"}`}
          name="location"
          defaultValue={defaultLocation}
          placeholder="Piazza Vecchia, Bergamo"
          maxLength={80}
        />
        {fieldError("location")}
      </div>
      {state.error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {state.error}
        </p>
      ) : null}
      {/* Telefono: pulsanti a tutta larghezza, uno sotto l'altro */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap [&>button]:max-sm:h-11">
        {mode === "create" ? (
          <>
            {canActivate ? (
              <Button type="submit" name="intent" value="activate" disabled={pending}>
                {pending ? "Salvataggio…" : "Crea e attiva"}
              </Button>
            ) : null}
            <Button
              type="submit"
              name="intent"
              value="plan"
              variant={canActivate ? "outline" : "default"}
              disabled={pending}
            >
              Salva tra i prossimi
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" disabled={pending}>
              {pending ? "Salvataggio…" : "Salva modifiche"}
            </Button>
            {onDone ? (
              <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
                Annulla
              </Button>
            ) : null}
          </>
        )}
      </div>
    </form>
  );
}
