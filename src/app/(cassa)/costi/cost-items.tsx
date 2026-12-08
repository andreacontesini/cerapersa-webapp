"use client";

import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  COST_UNITS,
  formatQty,
  qtyToInput,
  UNIT_LABELS,
  unitCostCents,
  type CostItem,
  type CostUnit,
} from "@/lib/costs";
import { centsToInput, formatEuro } from "@/lib/money";
import { formatEventDateShort } from "@/lib/time";
import { deleteCostItemAction, saveCostItemAction } from "./actions";
import { SELECT_CLASS } from "./product-card";

/** Costo unitario leggibile: al kg o al litro per peso e volume, al pezzo per il resto. */
function unitPrice(item: CostItem): string {
  const u = unitCostCents(item);
  if (item.unit === "g") return `${formatEuro(Math.round(u * 1000))}/kg`;
  if (item.unit === "ml") return `${formatEuro(Math.round(u * 1000))}/L`;
  return `${formatEuro(Math.round(u))}/${UNIT_LABELS[item.unit]}`;
}

/** Elenco delle voci di costo, con modifica, eliminazione e aggiunta. */
export function CostItems({ items, usedIds }: { items: CostItem[]; usedIds: number[] }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const used = new Set(usedIds);

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) =>
          editing === item.id ? (
            <li
              key={item.id}
              className="rounded-lg border border-linea bg-card p-4 md:col-span-2 xl:col-span-3"
            >
              <ItemForm item={item} used={used.has(item.id)} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-lg border border-linea bg-card px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="font-medium">{item.name}</span>
                <span className="text-sm tabular-nums">
                  {formatQty(item.pack_qty)} {UNIT_LABELS[item.unit]} a{" "}
                  {formatEuro(item.pack_price_cents)}
                  <span className="text-muted-foreground"> · {unitPrice(item)}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {item.supplier ? `${item.supplier} · ` : ""}
                  aggiornato il {formatEventDateShort(item.updated_at.slice(0, 10))}
                  {item.updated_by_name ? ` da ${item.updated_by_name}` : ""}
                  {item.url ? (
                    <>
                      {" · "}
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
                      >
                        pagina del prodotto
                        <ExternalLink aria-hidden className="size-3" />
                      </a>
                    </>
                  ) : null}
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
            </li>
          ),
        )}
        {items.length === 0 ? (
          <li className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground md:col-span-2 xl:col-span-3">
            Nessuna voce: caricale con npm run costs:import oppure aggiungile qui.
          </li>
        ) : null}
      </ul>
      {editing === "new" ? (
        <div className="rounded-lg border border-linea bg-card p-4">
          <ItemForm item={null} used={false} onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11"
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

  const field = (id: string) => `item-${key}-${id}`;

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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1fr]">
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
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("supplier")}>
            Fornitore <span className="font-normal text-muted-foreground">(facoltativo)</span>
          </Label>
          <Input
            id={field("supplier")}
            name="supplier"
            defaultValue={item?.supplier ?? ""}
            maxLength={80}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("url")}>
            Link <span className="font-normal text-muted-foreground">(facoltativo)</span>
          </Label>
          <Input
            id={field("url")}
            name="url"
            type="url"
            defaultValue={item?.url ?? ""}
            placeholder="https://"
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
          defaultValue={item?.note ?? ""}
          maxLength={1000}
          rows={2}
          className="w-full rounded-md border border-input bg-white px-3 py-2 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-base"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone">
          {error}
        </p>
      ) : null}
      {confirmDelete ? (
        <div className="flex flex-col gap-2 rounded-md bg-mattone-chiaro px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-mattone">Eliminare «{item?.name}»?</p>
          <div className="flex gap-2 [&>button]:max-sm:h-11 [&>button]:max-sm:flex-1">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={remove}
              disabled={pending}
            >
              Elimina
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmDelete(false)}
              disabled={pending}
            >
              Annulla
            </Button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvataggio…" : item ? "Salva" : "Aggiungi voce"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
        {item && !used && !confirmDelete ? (
          <Button
            type="button"
            variant="outline"
            className="text-mattone sm:ml-auto"
            onClick={() => setConfirmDelete(true)}
            disabled={pending}
          >
            Elimina voce
          </Button>
        ) : null}
      </div>
      {item && used ? (
        <p className="text-xs text-muted-foreground">
          Usata in una ricetta: per eliminarla toglila prima dal prodotto.
        </p>
      ) : null}
    </form>
  );
}
