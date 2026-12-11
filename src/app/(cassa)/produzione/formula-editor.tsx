"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fitsKind,
  formatAmount,
  qtyToInput,
  type ProductionKind,
  type StockItem,
} from "@/lib/stock";
import { formulaOf, type StockData } from "@/lib/stock-production";
import { saveFormulaAction } from "./actions";

/** Formula per un pezzo: grammi di fragranza + materie del magazzino adatte al tipo. */
export function FormulaEditor({ kind, data }: { kind: ProductionKind; data: StockData }) {
  const [editing, setEditing] = useState(false);
  const f = formulaOf(kind, data);
  if (editing) return <FormulaForm kind={kind} data={data} onDone={() => setEditing(false)} />;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col text-sm">
        <li className="flex justify-between gap-3 border-t border-linea py-1.5 first:border-t-0">
          <span>
            Fragranza <span className="text-muted-foreground">(scelta nel calcolatore)</span>
          </span>
          <span className="tabular-nums">
            {f.fragranceQty !== null ? formatAmount(f.fragranceQty, "g") : "—"}
          </span>
        </li>
        {f.lines.map((l) => (
          <li key={l.item.id} className="flex justify-between gap-3 border-t border-linea py-1.5">
            <span>{l.item.name}</span>
            <span className="tabular-nums">{formatAmount(l.qty, l.item.unit)}</span>
          </li>
        ))}
      </ul>
      <Button variant="outline" className="self-start max-sm:h-11" onClick={() => setEditing(true)}>
        Modifica formula
      </Button>
    </div>
  );
}

type FormLine = { itemId: number; qty: string };

function FormulaForm({
  kind,
  data,
  onDone,
}: {
  kind: ProductionKind;
  data: StockData;
  onDone: () => void;
}) {
  const f = formulaOf(kind, data);
  const [fragranceQty, setFragranceQty] = useState(
    f.fragranceQty !== null ? qtyToInput(f.fragranceQty) : "",
  );
  const [lines, setLines] = useState<FormLine[]>(
    f.lines.map((l) => ({ itemId: l.item.id, qty: qtyToInput(l.qty) })),
  );
  const [toAdd, setToAdd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byId = new Map(data.items.map((i) => [i.id, i]));
  const present = new Set(lines.map((l) => l.itemId));
  const free = data.items.filter(
    (i: StockItem) => i.category !== "fragranze" && fitsKind(i.uses, kind) && !present.has(i.id),
  );

  const save = () =>
    start(async () => {
      const r = await saveFormulaAction(kind, { fragranceQty, lines });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success("Formula salvata");
      onDone();
    });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Per un pezzo</legend>
        <QtyRow
          id={`formula-${kind}-fragranza`}
          label="Fragranza (scelta nel calcolatore)"
          unit="g"
          value={fragranceQty}
          onChange={setFragranceQty}
        />
        {lines.map((l, idx) => {
          const item = byId.get(l.itemId);
          return (
            <QtyRow
              key={l.itemId}
              id={`formula-${kind}-${l.itemId}`}
              label={item?.name ?? "Voce eliminata"}
              unit={item?.unit ?? "pz"}
              value={l.qty}
              onChange={(v) => setLines(lines.map((x, i) => (i === idx ? { ...x, qty: v } : x)))}
              onRemove={() => setLines(lines.filter((_, i) => i !== idx))}
            />
          );
        })}
        <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
          <select
            aria-label="Voce da aggiungere"
            className={SELECT_CLASS}
            value={toAdd}
            onChange={(e) => setToAdd(e.target.value)}
          >
            <option value="">
              {free.length > 0 ? "Aggiungi una voce del magazzino…" : "Nessun'altra voce adatta"}
            </option>
            {free.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            className="max-md:h-10"
            disabled={!toAdd}
            onClick={() => {
              setLines([...lines, { itemId: Number(toAdd), qty: "1" }]);
              setToAdd("");
            }}
          >
            Aggiungi
          </Button>
        </div>
      </fieldset>
      {error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvataggio…" : "Salva formula"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

function QtyRow({
  id,
  label,
  unit,
  value,
  onChange,
  onRemove,
}: {
  id: string;
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_7rem_auto] items-center gap-2">
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          value={value}
          className="pr-10 text-right"
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
          {unit}
        </span>
      </div>
      {onRemove ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:h-10"
          onClick={onRemove}
        >
          Togli
        </Button>
      ) : (
        <span className="w-14" aria-hidden />
      )}
    </div>
  );
}
