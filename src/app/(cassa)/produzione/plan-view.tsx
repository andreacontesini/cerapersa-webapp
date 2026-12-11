"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PlanData, PlanRow } from "@/lib/production-plan";
import { clearPlanAction, removePlanRowAction, setPlanQtyAction } from "./actions";

/** Righe del piano con pezzi modificabili (si salvano uscendo dal campo), Togli e Svuota. */
export function PlanView({ rows, data }: { rows: PlanRow[]; data: PlanData }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, start] = useTransition();
  const productName = (id: number) =>
    data.products.find((p) => p.id === id)?.name ?? "Prodotto eliminato";
  const fragranceName = (id: number | null) =>
    id === null ? null : (data.fragrances.find((f) => f.id === id)?.name ?? null);

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Il piano è vuoto: usa il calcolatore qui sopra e premi Aggiungi al piano.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-lg border border-linea bg-card">
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex items-center gap-3 border-t border-linea px-4 py-2 first:border-t-0"
          >
            <span className="min-w-0 flex-1">
              {productName(r.product_id)}
              {fragranceName(r.fragrance_id) ? (
                <span className="text-muted-foreground"> · {fragranceName(r.fragrance_id)}</span>
              ) : null}
            </span>
            <QtyInput row={r} />
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-10"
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
          </li>
        ))}
      </ul>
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
            Sì, svuota il piano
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
          Svuota piano
        </Button>
      )}
    </div>
  );
}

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
