import { ExternalLink } from "lucide-react";
import type { PlanSummary } from "@/lib/production-plan";
import { cn } from "@/lib/utils";
import { formatAmount } from "./format";

/** Fragranze (serve, hai, manca) e altre voci (totale e confezioni). print: link per intero. */
export function PlanSummaryView({
  summary,
  print = false,
}: {
  summary: PlanSummary;
  print?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      {summary.errors.length > 0 ? (
        <ul className="rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
          {summary.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {summary.fragrances.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Fragranze</h3>
          <ul className="rounded-lg border border-linea bg-card">
            {summary.fragrances.map((f) => (
              <li
                key={f.fragrance.id}
                className="flex flex-col gap-0.5 border-t border-linea px-4 py-2 first:border-t-0 sm:flex-row sm:justify-between sm:gap-3"
              >
                <span>
                  <span className="font-medium">{f.fragrance.name}</span>
                  {f.fragrance.supplier ? (
                    <span className="text-muted-foreground"> · {f.fragrance.supplier}</span>
                  ) : null}
                  {f.fragrance.url ? (
                    print ? (
                      <span className="block text-xs break-all text-muted-foreground">
                        {f.fragrance.url}
                      </span>
                    ) : (
                      <a
                        href={f.fragrance.url}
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
                  serve {formatAmount(f.need, "g")} · hai {formatAmount(f.stock, "g")} ·{" "}
                  <span
                    className={cn(
                      "font-semibold",
                      f.missing > 0 ? "text-mattone" : "text-muted-foreground",
                    )}
                  >
                    {f.missing > 0 ? `manca ${formatAmount(f.missing, "g")}` : "basta"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {summary.items.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Cera, alcool e packaging</h3>
          <ul className="rounded-lg border border-linea bg-card">
            {summary.items.map((i) => (
              <li
                key={i.item.id}
                className="flex justify-between gap-3 border-t border-linea px-4 py-2 first:border-t-0"
              >
                <span>{i.item.name}</span>
                <span className="tabular-nums">
                  {formatAmount(i.need, i.item.unit)}
                  <span className="text-muted-foreground">
                    {" "}
                    · {i.packs} × {formatAmount(i.item.pack_qty, i.item.unit)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
