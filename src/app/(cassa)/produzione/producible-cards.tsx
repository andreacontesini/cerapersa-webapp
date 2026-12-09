import type { ProducibleRow } from "@/lib/materials";
import { cn } from "@/lib/utils";

/**
 * Cosa posso produrre con le giacenze di oggi: una scheda per prodotto, un numero per
 * fragranza, e cosa blocca (la materia prima che finisce per prima, fragranza esclusa).
 */
export function ProducibleCards({ rows }: { rows: ProducibleRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna formula: aggiungila in fondo alla pagina, in Formule.
      </p>
    );
  }
  const products = [...new Set(rows.map((r) => r.productId))].map((id) =>
    rows.filter((r) => r.productId === id),
  );
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {products.map((group) => {
        const first = group[0];
        const withFragrance = group.some((r) => r.fragrance !== null);
        const sorted = [...group].sort(
          (a, b) =>
            b.pieces - a.pieces ||
            (a.fragrance?.name ?? "").localeCompare(b.fragrance?.name ?? "", "it"),
        );
        const blocker =
          first.piecesWithoutFragrance !== null && first.limitingWithoutFragrance
            ? `${first.limitingWithoutFragrance}: al massimo ${first.piecesWithoutFragrance} pezzi, qualunque fragranza`
            : !withFragrance && first.limitingName && !first.error
              ? `Finisce prima: ${first.limitingName}`
              : null;
        return (
          <section
            key={first.productId}
            aria-label={first.productName}
            className="flex flex-col gap-3 rounded-lg border border-linea bg-card p-4"
          >
            <h3 className="font-semibold">{first.productName}</h3>
            {withFragrance ? (
              <ul className="flex flex-col">
                {sorted.map((r) => (
                  <li
                    key={r.fragrance?.id ?? 0}
                    className="flex items-baseline justify-between gap-3 border-t border-linea py-1.5 text-sm first:border-t-0"
                  >
                    <span>{r.fragrance?.name ?? r.error}</span>
                    <span
                      className={cn(
                        "text-lg font-semibold tabular-nums",
                        r.pieces === 0 && "text-mattone",
                      )}
                    >
                      {r.error ? "—" : r.pieces}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p
                className={cn(
                  "text-3xl font-semibold tabular-nums",
                  first.pieces === 0 && "text-mattone",
                )}
              >
                {first.error ? "—" : first.pieces}
                <span className="ml-1.5 text-sm font-normal text-muted-foreground">pezzi</span>
              </p>
            )}
            {first.error && !withFragrance ? (
              <p className="text-xs text-mattone">{first.error}</p>
            ) : null}
            {blocker ? (
              <p className="rounded-md bg-crema/70 px-3 py-2 text-xs text-foreground/80">
                {blocker}
              </p>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
