import type { MovementReason, MovementRow } from "@/lib/materials-repo";
import { formatEventDateShort } from "@/lib/time";
import { formatAmount } from "./format";

const REASONS: Record<MovementReason, string> = {
  arrivo: "Arrivo",
  correzione: "Correzione",
  uso_altro: "Usato per altro",
  produzione: "Produzione",
  annullo_produzione: "Produzione annullata",
};

/** Ultimi 100 movimenti, in una sezione chiusa che si apre al clic. */
export function MovementsLog({ rows }: { rows: MovementRow[] }) {
  return (
    <details className="rounded-lg border border-linea bg-card">
      <summary className="cursor-pointer px-4 py-3 font-semibold">
        Storico movimenti ({rows.length})
      </summary>
      <ul className="flex flex-col border-t border-linea text-sm">
        {rows.map((m) => (
          <li
            key={m.id}
            className="flex justify-between gap-3 border-b border-linea px-4 py-2.5 last:border-0"
          >
            <span>
              {m.item_name} · {REASONS[m.reason]}
              {m.note ? ` · ${m.note}` : ""}
              <span className="block text-xs text-muted-foreground">
                {formatEventDateShort(m.created_at.slice(0, 10))}
                {m.created_by_name ? ` · ${m.created_by_name}` : ""}
              </span>
            </span>
            <span className="whitespace-nowrap tabular-nums">
              {m.delta > 0 ? "+" : ""}
              {formatAmount(m.delta, m.unit)}
            </span>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="px-4 py-2.5 text-muted-foreground">Nessun movimento.</li>
        ) : null}
      </ul>
    </details>
  );
}
