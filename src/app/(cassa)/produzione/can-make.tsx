import Link from "next/link";
import { formatAmount, piecesLabel, type ProductionKind, type StockItem } from "@/lib/stock";
import type { CanMakeRow } from "@/lib/stock-production";

/** Quanti pezzi puoi realizzare con il magazzino per ogni fragranza (e la materia che finisce prima, se non è la fragranza) e fondi da finire. */
export function CanMake({
  kind,
  rows,
  leftovers,
}: {
  kind: ProductionKind;
  rows: CanMakeRow[];
  leftovers: StockItem[];
}) {
  if (rows.length === 0 && leftovers.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna fragranza in giacenza per questo tipo: carica gli arrivi in{" "}
        <Link href="/magazzino" className="underline underline-offset-2">
          Magazzino
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
      <ul className="flex flex-col rounded-lg border border-linea bg-card text-sm">
        {rows.map((r) => (
          <li
            key={r.fragrance.id}
            className="flex flex-col gap-0.5 border-t border-linea px-4 py-2.5 first:border-t-0 sm:flex-row sm:justify-between sm:gap-3"
          >
            <span>
              <span className="font-medium">{r.fragrance.name}</span>{" "}
              <span className="text-muted-foreground">
                ({formatAmount(r.fragrance.stock_qty, r.fragrance.unit)})
              </span>
            </span>
            <span className="tabular-nums">
              <span className="font-semibold">{piecesLabel(kind, r.pieces)}</span>
              {/* Solo se a fermarti è una materia e non la fragranza: è quella da ricomprare */}
              {r.limit.id !== r.fragrance.id ? (
                <span className="text-mattone">
                  {" "}
                  · {r.pieces === 0 ? "manca" : "finisce prima"}: {r.limit.name}
                </span>
              ) : null}
            </span>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="px-4 py-2.5 text-muted-foreground">
            Nessuna fragranza basta per un pezzo.
          </li>
        ) : null}
      </ul>
      <div className="flex flex-col gap-2 rounded-lg border border-linea bg-card px-4 py-3 text-sm">
        <h3 className="font-semibold">Fondi da finire</h3>
        <ul className="flex flex-col gap-1">
          {leftovers.map((f) => (
            <li key={f.id} className="flex justify-between gap-3">
              <span>{f.name}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatAmount(f.stock_qty, f.unit)}
              </span>
            </li>
          ))}
          {leftovers.length === 0 ? <li className="text-muted-foreground">Nessun fondo.</li> : null}
        </ul>
      </div>
    </div>
  );
}
