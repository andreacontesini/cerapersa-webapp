"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { CostItem } from "@/lib/costs";
import { encodePlan, type PlanLine } from "@/lib/materials";
import type { FormulaOption } from "./production-form";

const key = (productId: number, fragranceId: number | null) => `${productId}:${fragranceId ?? ""}`;

/**
 * Da ordinare: scrivi quanti pezzi vuoi fare per prodotto e fragranza. Il piano vive
 * nell'indirizzo (?piano=…) e la lista della spesa sotto si ricalcola sul server.
 */
export function OrderGrid({
  formulas,
  fragrances,
  plan,
}: {
  formulas: FormulaOption[];
  fragrances: CostItem[];
  plan: PlanLine[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(plan.map((l) => [key(l.productId, l.fragranceId), String(l.qty)])),
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const withFragrance = formulas.filter((f) => f.needsFragrance);
  const without = formulas.filter((f) => !f.needsFragrance);
  if (formulas.length === 0) {
    return <p className="text-sm text-muted-foreground">Aggiungi prima una formula.</p>;
  }

  const set = (k: string, v: string) => {
    const next = { ...values, [k]: v };
    setValues(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const lines: PlanLine[] = Object.entries(next)
        .filter(([, q]) => /^\d{1,5}$/.test(q.trim()) && Number(q) > 0)
        .map(([k2, q]) => {
          const [p, f] = k2.split(":");
          return { productId: Number(p), fragranceId: f ? Number(f) : null, qty: Number(q) };
        });
      const q = encodePlan(lines);
      router.replace(q ? `/produzione?piano=${q}#ordinare` : "/produzione#ordinare", {
        scroll: false,
      });
    }, 400);
  };
  const cell = (productId: number, fragranceId: number | null, label: string) => {
    const k = key(productId, fragranceId);
    return (
      <Input
        aria-label={label}
        inputMode="numeric"
        placeholder="0"
        value={values[k] ?? ""}
        onChange={(e) => set(k, e.target.value)}
        className="w-20 text-right tabular-nums"
      />
    );
  };

  return (
    <div className="flex flex-col gap-4 lg:max-w-2xl">
      {withFragrance.length > 0 ? (
        fragrances.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aggiungi le fragranze in Giacenze per ordinare candele e spray.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-linea bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Fragranza</th>
                  {withFragrance.map((f) => (
                    <th key={f.id} className="px-2 py-2 text-right font-medium last:pr-4">
                      {f.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fragrances.map((fr) => (
                  <tr key={fr.id} className="border-t border-linea">
                    <td className="px-4 py-1.5">{fr.name}</td>
                    {withFragrance.map((f) => (
                      <td key={f.id} className="px-2 py-1.5 last:pr-4">
                        <div className="flex justify-end">
                          {cell(f.id, fr.id, `${f.name}, ${fr.name}: pezzi da fare`)}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
      {without.length > 0 ? (
        <ul className="rounded-lg border border-linea bg-card">
          {without.map((f) => (
            <li
              key={f.id}
              className="flex items-center justify-between gap-3 border-t border-linea px-4 py-1.5 text-sm first:border-t-0"
            >
              <span>{f.name}</span>
              {cell(f.id, null, `${f.name}: pezzi da fare`)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
