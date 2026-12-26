import { ExternalLink } from "lucide-react";
import { CATEGORY_LABELS, formatAmount, type StockItem } from "@/lib/stock";
import { toBuy, type Need, type ShoppingGroup } from "@/lib/stock-production";

/** Da comprare (Step 55): solo quello che manca, con Compra X; quelle che bastano sono in fondo, chiuse. */
export function ShoppingView({ groups, errors }: { groups: ShoppingGroup[]; errors: string[] }) {
  const { groups: buy, enough } = toBuy(groups);
  return (
    <div className="flex flex-col gap-4 text-sm">
      {errors.length > 0 ? (
        <ul className="rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {buy.length === 0 ? (
        <p className="rounded-lg border border-linea bg-salvia-chiara px-4 py-3 font-medium">
          Hai tutto quello che serve per la produzione in programma.
        </p>
      ) : (
        buy.map((g) => (
          <div key={g.category} className="flex flex-col gap-2">
            <h3 className="font-semibold">{CATEGORY_LABELS[g.category]}</h3>
            <ul className="rounded-lg border border-linea bg-card">
              {g.needs.map((n) => (
                <BuyRow key={n.item.id} need={n} />
              ))}
            </ul>
          </div>
        ))
      )}
      {enough.length > 0 ? (
        <details className="rounded-lg border border-linea bg-card px-4 py-2.5">
          <summary className="cursor-pointer text-muted-foreground">
            {enough.length === 1 ? "1 materia basta già" : `${enough.length} materie bastano già`}
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {enough.map((n) => (
              <li key={n.item.id} className="flex justify-between gap-3">
                <span>{n.item.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  serve {formatAmount(n.need, n.item.unit)} · hai{" "}
                  {formatAmount(n.stock, n.item.unit)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function BuyRow({ need: n }: { need: Need }) {
  return (
    <li className="flex flex-col gap-1 border-t border-linea px-4 py-3 first:border-t-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{n.item.name}</span>
        <span className="text-muted-foreground tabular-nums">
          serve {formatAmount(n.need, n.item.unit)} · hai{" "}
          {formatAmount(Math.max(0, n.stock), n.item.unit)}
        </span>
        <Where item={n.item} />
      </div>
      <span className="shrink-0 text-base font-semibold text-mattone tabular-nums">
        Compra {formatAmount(n.missing, n.item.unit)}
      </span>
    </li>
  );
}

/** Fornitore, nome originale (fragranze) e link del prodotto. */
function Where({ item }: { item: StockItem }) {
  const parts = [
    item.supplier,
    item.category === "fragranze" && item.original_name
      ? `nome originale ${item.original_name}`
      : null,
  ].filter(Boolean);
  if (parts.length === 0 && !item.url) return null;
  return (
    <span className="text-xs text-muted-foreground">
      {parts.join(" · ")}
      {item.url ? (
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer"
          className="ml-1 inline-flex items-center gap-0.5 underline underline-offset-2"
        >
          link
          <ExternalLink aria-hidden className="size-3" />
        </a>
      ) : null}
    </span>
  );
}
