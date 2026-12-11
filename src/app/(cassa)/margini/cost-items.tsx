"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  COST_UNITS,
  formatQty,
  isFragranceItem,
  qtyToInput,
  UNIT_LABELS,
  unitCostCents,
  type CostItem,
  type CostUnit,
} from "@/lib/costs";
import { centsToInput, formatEuro } from "@/lib/money";
import { deleteCostItemAction, saveCostItemAction } from "./actions";

/** Costo unitario leggibile: al kg o al litro per peso e volume, al pezzo per il resto. */
function unitPrice(item: CostItem): string {
  const u = unitCostCents(item);
  if (item.unit === "g") return `${formatEuro(Math.round(u * 1000))}/kg`;
  if (item.unit === "ml") return `${formatEuro(Math.round(u * 1000))}/L`;
  return `${formatEuro(Math.round(u))}/${UNIT_LABELS[item.unit]}`;
}

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";

/** Voci di costo: un costo per voce, valido per tutte le formule (Step 43). */
export function CostItems({ items, usedIds }: { items: CostItem[]; usedIds: number[] }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const used = new Set(usedIds);
  const close = () => setEditing(null);
  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-lg border border-linea bg-card">
        {items.map((item) => (
          <li key={item.id} className="border-t border-linea px-4 py-3 first:border-t-0">
            {editing === item.id ? (
              <ItemForm item={item} used={used.has(item.id)} onDone={close} />
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatQty(item.pack_qty)} {UNIT_LABELS[item.unit]} a{" "}
                    {formatEuro(item.pack_price_cents)} · {unitPrice(item)}
                    {item.note ? ` · ${item.note}` : ""}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start max-sm:h-10"
                  onClick={() => setEditing(item.id)}
                >
                  Modifica
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing === "new" ? (
        <div className="rounded-lg border border-linea bg-card p-4">
          <ItemForm item={null} used={false} onDone={close} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11 max-sm:w-full"
          onClick={() => setEditing("new")}
        >
          Nuova voce
        </Button>
      )}
    </div>
  );
}

function ItemForm({
  item,
  used,
  onDone,
}: {
  item: CostItem | null;
  used: boolean;
  onDone: () => void;
}) {
  const key = item?.id ?? "new";
  const [unit, setUnit] = useState<CostUnit>(item?.unit ?? "pz");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const field = (id: string) => `voce-${key}-${id}`;
  const locked = item !== null && isFragranceItem(item);

  const submit = (form: HTMLFormElement) =>
    start(async () => {
      const data = Object.fromEntries(
        [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
      );
      const r = await saveCostItemAction(item?.id ?? null, data);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(item ? "Voce aggiornata" : "Voce aggiunta");
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!item) return;
      const r = await deleteCostItemAction(item.id);
      if (!r.ok) {
        setError(r.error);
        setConfirmDelete(false);
        return;
      }
      toast.success("Voce eliminata");
      onDone();
    });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("name")}>Nome</Label>
        <Input id={field("name")} name="name" defaultValue={item?.name} maxLength={80} required />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("packQty")}>Quantità confezione</Label>
          <Input
            id={field("packQty")}
            name="packQty"
            inputMode="decimal"
            defaultValue={item ? qtyToInput(item.pack_qty) : "1"}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("unit")}>Unità</Label>
          <select
            id={field("unit")}
            name="unit"
            className={SELECT_CLASS}
            value={unit}
            onChange={(e) => setUnit(e.target.value as CostUnit)}
          >
            {COST_UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
          <Label htmlFor={field("packPrice")}>Prezzo confezione (€, IVA incl.)</Label>
          <Input
            id={field("packPrice")}
            name="packPrice"
            inputMode="decimal"
            defaultValue={item ? centsToInput(item.pack_price_cents) : ""}
            placeholder="37,97"
            required
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("note")}>
          Nota <span className="font-normal text-muted-foreground">(facoltativa)</span>
        </Label>
        <textarea
          id={field("note")}
          name="note"
          className={TEXTAREA_CLASS}
          defaultValue={item?.note ?? ""}
          maxLength={1000}
          rows={2}
        />
      </div>
      <p aria-live="polite" className={error ? ERROR_CLASS : "sr-only"}>
        {error ?? ""}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          Salva
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Annulla
        </Button>
        {item && !used && !locked ? (
          confirmDelete ? (
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
              Conferma eliminazione
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmDelete(true)}
            >
              Elimina
            </Button>
          )
        ) : null}
      </div>
    </form>
  );
}
