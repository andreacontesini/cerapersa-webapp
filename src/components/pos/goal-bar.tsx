import { Check, Target } from "lucide-react";
import { expenseCoverage } from "@/lib/expenses-repo";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Obiettivo del giorno in cassa: l'incassato copre le spese dell'evento?
 * Senza spese registrate non compare.
 */
export function GoalBar({ income, spent }: { income: number; spent: number }) {
  const c = expenseCoverage(income, spent);
  if (!c) return null;
  return (
    <section
      aria-label="Obiettivo: coprire le spese"
      className={cn(
        "flex flex-col gap-2 rounded-md border px-3 py-2.5",
        c.covered ? "border-salvia/60 bg-salvia-chiara" : "border-linea bg-card",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
        <p className="flex items-center gap-1.5 font-semibold">
          {c.covered ? (
            <Check aria-hidden className="size-4 text-salvia-scura" />
          ) : (
            <Target aria-hidden className="size-4 text-muted-foreground" />
          )}
          {c.covered ? "Spese coperte" : "Coprire le spese"}
        </p>
        <p className="tabular-nums">
          {c.covered ? (
            <>
              <span className="text-muted-foreground">guadagno </span>
              <span className="font-semibold text-salvia-scura">+{formatEuro(c.profit)}</span>
            </>
          ) : (
            <>
              <span className="font-semibold">{formatEuro(income)}</span>
              <span className="text-muted-foreground"> su {formatEuro(spent)} · mancano </span>
              <span className="font-semibold">{formatEuro(c.missing)}</span>
            </>
          )}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Spese coperte"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={c.percent}
        aria-valuetext={`${c.percent}% delle spese coperte`}
        className="h-2 overflow-hidden rounded-full bg-black/[0.07]"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 ease-out",
            c.covered ? "bg-salvia-scura" : "bg-antracite",
          )}
          style={{ width: `${c.percent}%` }}
        />
      </div>
    </section>
  );
}
