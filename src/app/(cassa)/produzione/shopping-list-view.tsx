import { ExternalLink } from "lucide-react";
import type { ShoppingList } from "@/lib/materials";
import { formatEuro } from "@/lib/money";
import { formatAmount, formatPacks } from "./format";

/** Lista della spesa per fornitore. print: link scritti per intero (si leggono sul foglio). */
export function ShoppingListView({ list, print = false }: { list: ShoppingList; print?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      {list.errors.map((e) => (
        <p key={e} role="alert" className="rounded-md bg-ambra-chiara px-4 py-3 text-sm">
          {e}
        </p>
      ))}
      {list.groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {list.enough.length > 0
            ? "Hai già tutto quello che serve."
            : "Scrivi cosa vuoi produrre per vedere cosa comprare."}
        </p>
      ) : null}
      {list.groups.map((g) => (
        <section
          key={g.supplier ?? "-"}
          className="flex break-inside-avoid flex-col gap-2 rounded-lg border border-linea bg-card p-4"
        >
          <h3 className="flex justify-between gap-3 font-semibold">
            <span>{g.supplier ?? "Senza fornitore"}</span>
            <span className="tabular-nums">{formatEuro(g.totalCents)}</span>
          </h3>
          <ul className="flex flex-col gap-2.5 text-sm">
            {g.rows.map((r) => (
              <li key={r.item.id} className="flex flex-col gap-0.5">
                <span className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-medium">{r.item.name}</span>
                  <span className="tabular-nums">
                    {formatPacks(r)} · {formatEuro(r.costCents)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  mancano {formatAmount(r.missing, r.item.unit)} (servono{" "}
                  {formatAmount(r.need, r.item.unit)}, in giacenza{" "}
                  {formatAmount(r.stock, r.item.unit)})
                </span>
                {r.item.url ? (
                  print ? (
                    <span className="text-xs break-all">{r.item.url}</span>
                  ) : (
                    <a
                      href={r.item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 self-start text-xs underline underline-offset-2"
                    >
                      pagina del prodotto <ExternalLink aria-hidden className="size-3" />
                    </a>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.groups.length > 0 ? (
        <p className="flex justify-between font-semibold">
          <span>Totale stimato</span>
          <span className="tabular-nums">{formatEuro(list.totalCents)}</span>
        </p>
      ) : null}
      {list.enough.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Già in casa:{" "}
          {list.enough
            .map((r) => `${r.item.name} (${formatAmount(r.need, r.item.unit)})`)
            .join(", ")}
        </p>
      ) : null}
    </div>
  );
}
