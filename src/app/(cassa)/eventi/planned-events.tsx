"use client";

import { MoreHorizontal } from "lucide-react";
import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { EventRow } from "@/lib/events-repo";
import { cn } from "@/lib/utils";
import { activateEvent, deleteEvent } from "./actions";
import { EventForm } from "./event-form";
import { ActivateConfirm } from "./getting-started";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

export function PlannedEvents({
  events,
  activeExists,
}: {
  events: (EventRow & { longDate: string })[];
  activeExists: boolean;
}) {
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">Nessun evento in programma.</p>;
  }
  return (
    <ul className="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-card">
      {events.map((e) => (
        <PlannedRow key={e.id} event={e} activeExists={activeExists} />
      ))}
    </ul>
  );
}

function PlannedRow({
  event,
  activeExists,
}: {
  event: EventRow & { longDate: string };
  activeExists: boolean;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "delete" | "activate">("view");
  const [pending, startTransition] = useTransition();
  const back = useCallback(() => setMode("view"), []);

  const activate = () =>
    startTransition(async () => {
      const res = await withProgress("Attivazione evento", EXPECTED_MS.activateEvent, () =>
        activateEvent(event.id),
      );
      if (res.error) {
        toast.error(res.error);
        return;
      }
      setMode("view");
      toast.success(`${event.name} è ora l'evento attivo`);
    });
  const remove = () =>
    startTransition(async () => {
      const res = await withProgress("Eliminazione evento", EXPECTED_MS.deleteEvent, () =>
        deleteEvent(event.id),
      );
      if (res.error) toast.error(res.error);
      else toast.success(`${event.name} eliminato`);
    });

  if (mode === "edit") {
    return (
      <li className="px-4 py-4">
        <EventForm
          mode="edit"
          id={event.id}
          defaultName={event.name}
          defaultDate={event.date}
          defaultLocation={event.location ?? ""}
          onDone={back}
        />
      </li>
    );
  }

  return (
    <li className={cn("flex flex-col gap-2 px-4 py-3", pending && "opacity-60")}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{event.name}</p>
          <p className="text-sm text-muted-foreground">
            <span className="first-letter:uppercase">{event.longDate}</span>
            {event.location ? `, ${event.location}` : ""}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={pending || activeExists || mode === "activate"}
          title={activeExists ? "Chiudi prima l'evento attivo" : undefined}
          onClick={() => setMode("activate")}
        >
          Attiva
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Altre azioni per ${event.name}`}
                disabled={pending}
              />
            }
          >
            <MoreHorizontal aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem onClick={() => setMode("edit")}>Modifica</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setMode("delete")}>
              Elimina…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {mode === "activate" ? (
        <ActivateConfirm
          name={event.name}
          longDate={event.longDate}
          pending={pending}
          onCancel={back}
          onConfirm={activate}
        />
      ) : null}
      {mode === "delete" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-mattone-chiaro px-3 py-2 text-sm">
          <span className="flex-1">Eliminare {event.name}?</span>
          <Button size="sm" variant="outline" disabled={pending} onClick={back}>
            No
          </Button>
          <Button size="sm" variant="destructive" disabled={pending} onClick={remove}>
            Sì, elimina
          </Button>
        </div>
      ) : null}
    </li>
  );
}
