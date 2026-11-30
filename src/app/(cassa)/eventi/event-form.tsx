"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createEvent, updateEvent, type EventFormState } from "./actions";

export function EventForm({
  mode,
  defaultName = "",
  defaultDate,
  onDone,
}: {
  mode: "create" | "edit";
  defaultName?: string;
  defaultDate: string;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<EventFormState, FormData>(
    mode === "create" ? createEvent : updateEvent,
    {},
  );

  useEffect(() => {
    if (!state.ok) return;
    toast.success(mode === "create" ? "Evento creato e attivato" : "Evento aggiornato");
    onDone?.();
  }, [state, mode, onDone]);

  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="event-name">Nome del mercatino</Label>
          <Input
            id="event-name"
            name="name"
            defaultValue={defaultName}
            placeholder="Mercatino di Natale, Bergamo"
            maxLength={80}
            required
            autoFocus={mode === "create"}
            aria-invalid={state.fieldErrors?.name ? true : undefined}
          />
          {state.fieldErrors?.name ? (
            <p className="text-sm text-mattone">{state.fieldErrors.name}</p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="event-date">Data</Label>
          <Input
            id="event-date"
            name="date"
            type="date"
            defaultValue={defaultDate}
            required
            aria-invalid={state.fieldErrors?.date ? true : undefined}
          />
          {state.fieldErrors?.date ? (
            <p className="text-sm text-mattone">{state.fieldErrors.date}</p>
          ) : null}
        </div>
      </div>
      {state.error ? (
        <p role="alert" className="rounded-lg bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending
            ? "Salvataggio su WooCommerce…"
            : mode === "create"
              ? "Crea e attiva evento"
              : "Salva modifiche"}
        </Button>
        {mode === "edit" && onDone ? (
          <Button type="button" size="lg" variant="ghost" onClick={onDone} disabled={pending}>
            Annulla
          </Button>
        ) : null}
      </div>
    </form>
  );
}
