import Link from "next/link";
import type { CanMakeRow } from "@/lib/production-plan";
import { formatAmount } from "./format";

/** Consigli A (cosa puoi fare con quello che hai) e B (fondi da finire). */
export function Hints({ canMake, leftovers }: { canMake: CanMakeRow[]; leftovers: CanMakeRow[] }) {
  if (canMake.length === 0 && leftovers.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna fragranza in giacenza: scrivi i grammi che hai in{" "}
        <Link href="/fragranze" className="underline underline-offset-2">
          Fragranze
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-2 rounded-lg border border-linea bg-card px-4 py-3">
        <h3 className="text-sm font-semibold">Cosa puoi fare con quello che hai</h3>
        <ul className="flex flex-col gap-1 text-sm">
          {canMake.map((r) => (
            <li key={`${r.fragrance.id}-${r.product.id}`} className="flex justify-between gap-3">
              <span>
                {r.fragrance.name}{" "}
                <span className="text-muted-foreground">
                  ({formatAmount(r.fragrance.stock_g, "g")})
                </span>
              </span>
              <span className="tabular-nums">
                {r.pieces} × {r.product.name.toLowerCase()}
              </span>
            </li>
          ))}
          {canMake.length === 0 ? (
            <li className="text-muted-foreground">Nessuna fragranza basta per un pezzo intero.</li>
          ) : null}
        </ul>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-linea bg-card px-4 py-3">
        <h3 className="text-sm font-semibold">Fondi da finire</h3>
        <ul className="flex flex-col gap-1 text-sm">
          {leftovers.map((r) => (
            <li key={r.fragrance.id} className="flex justify-between gap-3">
              <span>
                {r.fragrance.name}{" "}
                <span className="text-muted-foreground">
                  ({formatAmount(r.fragrance.stock_g, "g")})
                </span>
              </span>
              <span className={r.pieces === 0 ? "text-mattone" : "tabular-nums"}>
                {r.pieces === 0
                  ? "non basta per un pezzo"
                  : `${r.pieces} × ${r.product.name.toLowerCase()}`}
              </span>
            </li>
          ))}
          {leftovers.length === 0 ? (
            <li className="text-muted-foreground">Nessun fondo da finire.</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
