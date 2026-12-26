"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatAmount, parsePieces, piecesLabel, type ProductionKind } from "@/lib/stock";
import { ceilUnit, fragrancesFor, needsFor, type StockData } from "@/lib/stock-production";
import { addToPlanAction } from "./actions";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";

/**
 * Fragranza + pezzi → cosa serve, quanto è disponibile, quanto manca; poi "Aggiungi alla
 * produzione". data ha già tolto la produzione in programma (reserved: quanto, per materia).
 */
export function Calculator({
  kind,
  data,
  reserved,
}: {
  kind: ProductionKind;
  data: StockData;
  reserved: Record<number, number>;
}) {
  const choices = fragrancesFor(kind, data.items);
  const [fragranceId, setFragranceId] = useState("");
  const [qty, setQty] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = parsePieces(qty);
  const result =
    fragranceId !== "" && n !== null ? needsFor(kind, Number(fragranceId), n, data) : null;

  const add = () =>
    start(async () => {
      const r = await addToPlanAction(kind, Number(fragranceId), qty);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setError(null);
      const name = choices.find((f) => f.id === Number(fragranceId))?.name ?? "";
      toast.success(`${piecesLabel(kind, n ?? 0)} ${name}: aggiunte alla produzione`);
    });

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`calc-${kind}-fragranza`}>Fragranza</Label>
          <select
            id={`calc-${kind}-fragranza`}
            className={SELECT_CLASS}
            value={fragranceId}
            onChange={(e) => {
              setFragranceId(e.target.value);
              setError(null);
            }}
          >
            <option value="">
              {choices.length > 0 ? "Scegli…" : "Nessuna fragranza in magazzino"}
            </option>
            {choices.map((f) => (
              <option key={f.id} value={f.id}>
                {`${f.name} · ${formatAmount(f.stock_qty, f.unit)} ${reserved[f.id] ? "disponibili" : "in casa"}`}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`calc-${kind}-pezzi`}>Pezzi</Label>
          <Input
            id={`calc-${kind}-pezzi`}
            inputMode="numeric"
            value={qty}
            onChange={(e) => {
              setQty(e.target.value);
              setError(null);
            }}
            className="text-right tabular-nums"
          />
        </div>
      </div>

      <div aria-live="polite" className="min-h-16 text-sm">
        {result === null ? (
          <p className="text-muted-foreground">Scegli fragranza e pezzi: qui vedi cosa serve.</p>
        ) : !result.ok ? (
          <p className="text-mattone">{result.error}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {result.value.map((x, i) => (
              <li key={x.item.id} className={i === 0 ? "font-medium" : undefined}>
                {x.item.name}: {formatAmount(x.need, x.item.unit)}
                <span className={x.missing > 0 ? "text-mattone" : "text-muted-foreground"}>
                  {reserved[x.item.id]
                    ? ` · disponibili ${formatAmount(x.stock, x.item.unit)} (${formatAmount(ceilUnit(reserved[x.item.id]), x.item.unit)} già in programma)`
                    : ` · ne hai ${formatAmount(x.stock, x.item.unit)}`}
                  {x.missing > 0 ? `, mancano ${formatAmount(x.missing, x.item.unit)}` : " ✓"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p aria-live="polite" className={error ? ERROR_CLASS : "sr-only"}>
        {error ?? ""}
      </p>
      <Button
        className="self-start max-sm:h-11 max-sm:w-full"
        disabled={pending || result === null || !result.ok}
        onClick={add}
      >
        Aggiungi alla produzione
      </Button>
    </div>
  );
}
