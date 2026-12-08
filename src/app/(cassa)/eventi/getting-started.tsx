"use client";

import { CalendarDays, PackageOpen, ShoppingBasket } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { withProgress } from "@/components/progress-toast";
import { Button } from "@/components/ui/button";
import { EXPECTED_MS } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { activateEvent } from "./actions";

const STEPS = [
  {
    icon: CalendarDays,
    title: "Evento",
    text: "Crea il mercatino o attivane uno in programma.",
  },
  {
    icon: PackageOpen,
    title: "Carico",
    text: "Indica quanti pezzi porti al banco.",
  },
  {
    icon: ShoppingBasket,
    title: "Cassa",
    text: "Vendi. Incassi e spese finiscono in Vendite evento, sotto Cassa.",
  },
];

/** Porta al modulo "Nuovo evento" e mette il cursore nel nome. */
function goToNewEvent() {
  const section = document.getElementById("nuovo-evento");
  section?.scrollIntoView({ behavior: "smooth", block: "start" });
  section?.querySelector<HTMLInputElement>("input[name=name]")?.focus({ preventScroll: true });
}

/**
 * Percorso guidato quando non c'è un evento attivo: tre tappe collegate da una linea
 * (orizzontale dal tablet in su, verticale sul telefono). La prima è quella da fare adesso.
 */
export function GettingStarted({
  nextPlanned,
}: {
  /** Il primo evento in programma: si attiva da qui con un clic */
  nextPlanned: { id: string; name: string; shortDate: string; longDate: string } | null;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const activateNext = () =>
    nextPlanned &&
    startTransition(async () => {
      const res = await withProgress("Attivazione evento", EXPECTED_MS.activateEvent, () =>
        activateEvent(nextPlanned.id),
      );
      if (res.error) {
        toast.error(res.error);
        return;
      }
      setConfirming(false);
      toast.success(`${nextPlanned.name} è ora l'evento attivo`);
    });

  return (
    <section
      aria-labelledby="per-iniziare"
      className="flex flex-col gap-6 rounded-xl border border-linea bg-card p-5 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="per-iniziare" className="text-lg font-semibold">
          Prepara il mercatino
        </h2>
        <p className="text-sm text-muted-foreground">
          Tre passaggi, poi si vende. Carico e Vendite evento compaiono appena un evento è attivo.
        </p>
      </div>

      <ol className="flex flex-col sm:grid sm:grid-cols-3 sm:gap-4">
        {STEPS.map((s, i) => {
          const current = i === 0;
          const last = i === STEPS.length - 1;
          return (
            <li
              key={s.title}
              aria-current={current ? "step" : undefined}
              className={cn(
                "relative flex gap-4 pb-6 last:pb-0 sm:flex-col sm:gap-3 sm:pb-0",
                // linea verso la tappa successiva: verticale sul telefono, orizzontale sopra
                !last &&
                  "before:absolute before:top-11 before:bottom-1 before:left-[1.1875rem] before:w-px before:bg-linea sm:before:top-5 sm:before:right-0 sm:before:bottom-auto sm:before:left-14 sm:before:h-px sm:before:w-auto",
              )}
            >
              <span
                className={cn(
                  "relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full",
                  current
                    ? "bg-antracite text-crema ring-4 ring-salvia-chiara"
                    : "border border-linea bg-crema text-muted-foreground",
                )}
              >
                <s.icon aria-hidden className="size-[1.125rem]" strokeWidth={current ? 2.1 : 1.8} />
              </span>
              <span className="flex flex-col gap-0.5 pt-1.5 sm:pt-0">
                <span className={cn("text-md font-semibold", !current && "text-foreground/60")}>
                  <span className="sr-only">Passaggio {i + 1}: </span>
                  {s.title}
                </span>
                <span
                  className={cn(
                    "text-sm",
                    current ? "text-foreground/80" : "text-muted-foreground",
                  )}
                >
                  {s.text}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="max-sm:h-11" onClick={goToNewEvent}>
          Crea un evento
        </Button>
        {nextPlanned ? (
          <Button
            size="lg"
            variant="outline"
            className="max-sm:h-11"
            disabled={pending || confirming}
            onClick={() => setConfirming(true)}
          >
            Attiva {nextPlanned.name} ({nextPlanned.shortDate})
          </Button>
        ) : null}
      </div>
      {nextPlanned && confirming ? (
        <ActivateConfirm
          name={nextPlanned.name}
          longDate={nextPlanned.longDate}
          pending={pending}
          onCancel={() => setConfirming(false)}
          onConfirm={activateNext}
        />
      ) : null}
    </section>
  );
}

/** Conferma prima di attivare un evento in programma (anche dall'elenco Prossimi eventi). */
export function ActivateConfirm({
  name,
  longDate,
  pending,
  onCancel,
  onConfirm,
}: {
  name: string;
  longDate: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-salvia-chiara px-4 py-3 text-sm">
      <span className="flex-1">
        Attivare {name} ({longDate})? Da quel momento Carico, Cassa e Vendite lavorano su questo
        evento.
      </span>
      <Button size="sm" variant="outline" disabled={pending} onClick={onCancel}>
        No
      </Button>
      <Button size="sm" disabled={pending} onClick={onConfirm}>
        {pending ? "Attivazione…" : "Sì, attiva"}
      </Button>
    </div>
  );
}
