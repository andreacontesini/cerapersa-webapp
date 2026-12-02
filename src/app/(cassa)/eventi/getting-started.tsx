import { CalendarDays, PackageOpen, ShoppingBasket } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    icon: CalendarDays,
    title: "Evento",
    text: "Crea il mercatino qui sotto con “Crea e attiva”, oppure attivane uno tra i prossimi.",
  },
  {
    icon: PackageOpen,
    title: "Carico",
    text: "Indica quanti pezzi porti al banco.",
  },
  {
    icon: ShoppingBasket,
    title: "Cassa",
    text: "Vendi. Incassi e spese li ritrovi in Vendite.",
  },
];

/** Percorso guidato quando non c'è un evento attivo: si parte da qui. */
export function GettingStarted({ hasPlanned }: { hasPlanned: boolean }) {
  return (
    <section
      aria-labelledby="per-iniziare"
      className="flex flex-col gap-4 rounded-lg border border-salvia/60 bg-salvia-chiara/60 p-5"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="per-iniziare" className="text-md font-semibold">
          Per iniziare
        </h2>
        <p className="text-sm text-muted-foreground">
          Carico, Cassa e Vendite si sbloccano appena un evento è attivo.
          {hasPlanned ? " Hai già dei prossimi eventi: puoi attivarne uno." : ""}
        </p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((s, i) => {
          const current = i === 0;
          return (
            <li
              key={s.title}
              aria-current={current ? "step" : undefined}
              className={cn(
                "flex items-start gap-3 rounded-md p-3 sm:flex-col sm:gap-2",
                current ? "bg-card shadow-[0_1px_2px_rgb(59_55_56/0.08)]" : "opacity-70",
              )}
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  current ? "bg-antracite text-crema" : "bg-card text-muted-foreground",
                )}
              >
                {i + 1}
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <s.icon aria-hidden className="size-4" />
                  {s.title}
                </span>
                <span className="text-sm text-muted-foreground">{s.text}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
