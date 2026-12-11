import { ExternalLink } from "lucide-react";
import { CATEGORY_LABELS, formatAmount } from "@/lib/stock";
import type { ShoppingGroup } from "@/lib/stock-production";
import { cn } from "@/lib/utils";

/** Da comprare: serve · hai · manca per materia; print: link scritti per intero. */
export function ShoppingView({
  groups,
  errors,
  print = false,
}: {
  groups: ShoppingGroup[];
  errors: string[];
  print?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      {errors.length > 0 ? (
        <ul className="rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {groups.map((g) => (
        <div key={g.category} className="flex flex-col gap-2">
          <h3 className="font-semibold">{CATEGORY_LABELS[g.category]}</h3>
          <ul className="rounded-lg border border-linea bg-card">
            {g.needs.map((n) => (
              <li
                key={n.item.id}
                className="flex flex-col gap-0.5 border-t border-linea px-4 py-2 first:border-t-0 sm:flex-row sm:justify-between sm:gap-3"
              >
                <span>
                  <span className="font-medium">{n.item.name}</span>
                  {n.item.supplier ? (
                    <span className="text-muted-foreground"> · {n.item.supplier}</span>
                  ) : null}
                  {n.item.url ? (
                    print ? (
                      <span className="block text-xs break-all text-muted-foreground">
                        {n.item.url}
                      </span>
                    ) : (
                      <a
                        href={n.item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-1 inline-flex items-center gap-0.5 text-xs underline underline-offset-2"
                      >
                        link
                        <ExternalLink aria-hidden className="size-3" />
                      </a>
                    )
                  ) : null}
                </span>
                <span className="tabular-nums">
                  serve {formatAmount(n.need, n.item.unit)} · hai{" "}
                  {formatAmount(n.stock, n.item.unit)} ·{" "}
                  <span
                    className={cn(
                      "font-semibold",
                      n.missing > 0 ? "text-mattone" : "text-muted-foreground",
                    )}
                  >
                    {n.missing > 0 ? `manca ${formatAmount(n.missing, n.item.unit)}` : "basta"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
