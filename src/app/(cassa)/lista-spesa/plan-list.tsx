"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  KIND_TITLES,
  piecesLabel,
  PRODUCTION_KINDS,
  type PlanRow,
  type StockItem,
} from "@/lib/stock";
import { planTotals } from "@/lib/stock-production";
import {
  clearPlanAction,
  markProducedAction,
  removePlanRowAction,
  setPlanQtyAction,
} from "../produzione/actions";

/** Produzione in programma, divisa in Candele e Spray: pezzi, Togli, Prodotta; Svuota. */
export function PlanList({
  rows,
  items,
}: {
  rows: readonly PlanRow[];
  items: readonly StockItem[];
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, start] = useTransition();
  const name = (id: number) => items.find((i) => i.id === id)?.name ?? "Fragranza eliminata";
  const totals = planTotals(rows);

  return (
    <div className="flex flex-col gap-4">
      {PRODUCTION_KINDS.map((kind) => {
        const own = rows.filter((r) => r.kind === kind);
        if (own.length === 0) return null;
        return (
          <div key={kind} className="flex flex-col gap-2">
            <h3 className="flex items-baseline justify-between gap-3 text-sm font-semibold">
              <span>{KIND_TITLES[kind]}</span>
              <span className="tabular-nums">{piecesLabel(kind, totals[kind])} da produrre</span>
            </h3>
            <ul className="rounded-lg border border-linea bg-card">
              {own.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-col gap-2 border-t border-linea px-4 py-2.5 first:border-t-0 sm:flex-row sm:items-center sm:gap-3"
                >
                  <span className="min-w-0 flex-1 font-medium">{name(r.fragrance_id)}</span>
                  <div className="flex items-center gap-2 [&>button]:max-sm:h-10">
                    <QtyInput row={r} />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await removePlanRowAction(r.id);
                          if (!res.ok) toast.error(res.error);
                        })
                      }
                    >
                      Togli
                    </Button>
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await markProducedAction(r.id);
                          if (!res.ok) {
                            toast.error(res.error, { duration: 10000 });
                            return;
                          }
                          toast.success(`${name(r.fragrance_id)}: prodotta, magazzino aggiornato`);
                        })
                      }
                    >
                      Prodotta
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {confirmClear ? (
        <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await clearPlanAction();
                if (!res.ok) toast.error(res.error);
                setConfirmClear(false);
              })
            }
          >
            Sì, svuota la produzione
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => setConfirmClear(false)}>
            Annulla
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11"
          onClick={() => setConfirmClear(true)}
        >
          Svuota produzione
        </Button>
      )}
    </div>
  );
}

/** Pezzi della riga: si salvano uscendo dal campo o con Invio. */
function QtyInput({ row }: { row: PlanRow }) {
  const shown = String(row.qty);
  const [value, setValue] = useState(shown);
  const [synced, setSynced] = useState(shown);
  const [pending, start] = useTransition();
  if (synced !== shown) {
    setSynced(shown);
    setValue(shown);
  }
  const save = () => {
    if (value.trim() === shown) return;
    start(async () => {
      const r = await setPlanQtyAction(row.id, value);
      if (!r.ok) {
        toast.error(r.error);
        setValue(shown);
      }
    });
  };
  return (
    <Input
      aria-label="Pezzi"
      inputMode="numeric"
      value={value}
      disabled={pending}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="w-20 text-right tabular-nums"
    />
  );
}
