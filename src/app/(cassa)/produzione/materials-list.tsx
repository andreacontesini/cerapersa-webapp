"use client";

import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  COST_UNITS,
  qtyToInput,
  UNIT_LABELS,
  unitCostCents,
  type CostItem,
  type CostUnit,
} from "@/lib/costs";
import {
  CATEGORY_DEFAULT_UNIT,
  CATEGORY_LABELS,
  MATERIAL_CATEGORIES,
  type MaterialCategory,
} from "@/lib/material-categories";
import { centsToInput, formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  arrivalAction,
  countAction,
  deleteMaterialAction,
  saveMaterialAction,
  usedElsewhereAction,
  type ActionResult,
} from "./actions";
import { formatAmount } from "./format";

/** Costo unitario leggibile: al kg o al litro per peso e volume, al pezzo per il resto. */
function unitPrice(item: CostItem): string {
  const u = unitCostCents(item);
  if (item.unit === "g") return `${formatEuro(Math.round(u * 1000))}/kg`;
  if (item.unit === "ml") return `${formatEuro(Math.round(u * 1000))}/L`;
  return `${formatEuro(Math.round(u))}/${UNIT_LABELS[item.unit]}`;
}

type Mode = "edit" | "arrival" | "use";
type Editing = { id: number | "new"; mode: Mode } | null;

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";

/**
 * Giacenze per categoria. La giacenza è un campo: scrivi il numero e si salva da solo
 * (uscendo dal campo o con Invio). Arrivato, Usato per altro e Modifica aprono la riga.
 */
export function MaterialsList({ items, usedIds }: { items: CostItem[]; usedIds: number[] }) {
  const [editing, setEditing] = useState<Editing>(null);
  const used = new Set(usedIds);
  const close = () => setEditing(null);
  const groups = MATERIAL_CATEGORIES.map((c) => ({
    category: c,
    items: items.filter((i) => i.category === c),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.category} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{CATEGORY_LABELS[g.category]}</h3>
          <ul className="rounded-lg border border-linea bg-card">
            {g.items.map((item) => (
              <li key={item.id} className="border-t border-linea px-4 py-3 first:border-t-0">
                {editing?.id === item.id ? (
                  editing.mode === "edit" ? (
                    <ItemForm item={item} used={used.has(item.id)} onDone={close} />
                  ) : editing.mode === "arrival" ? (
                    <ArrivalForm item={item} onDone={close} />
                  ) : (
                    <UseForm item={item} onDone={close} />
                  )
                ) : (
                  <MaterialRow item={item} onMode={(mode) => setEditing({ id: item.id, mode })} />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {items.length === 0 ? (
        <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
          Nessuna materia prima: aggiungila qui sotto.
        </p>
      ) : null}
      {editing?.id === "new" ? (
        <div className="rounded-lg border border-linea bg-card p-4">
          <ItemForm item={null} used={false} onDone={close} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11 max-sm:w-full"
          onClick={() => setEditing({ id: "new", mode: "edit" })}
        >
          Nuova materia prima
        </Button>
      )}
    </div>
  );
}

function MaterialRow({ item, onMode }: { item: CostItem; onMode: (m: Mode) => void }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
      <div className="flex items-start gap-3 lg:flex-1 lg:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium">{item.name}</span>
          <span className="text-xs text-muted-foreground">
            {formatAmount(item.pack_qty, item.unit)} a {formatEuro(item.pack_price_cents)} ·{" "}
            {unitPrice(item)}
            {item.supplier ? ` · ${item.supplier}` : ""}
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
        <StockInput item={item} />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:flex [&>button]:max-sm:h-10">
        <Button variant="outline" size="sm" onClick={() => onMode("arrival")}>
          Arrivato
        </Button>
        <Button variant="outline" size="sm" onClick={() => onMode("use")}>
          Usato per altro
        </Button>
        <Button variant="outline" size="sm" onClick={() => onMode("edit")}>
          Modifica
        </Button>
      </div>
    </div>
  );
}

/** Giacenza scritta a mano: salva uscendo dal campo o con Invio, solo se è cambiata. */
function StockInput({ item }: { item: CostItem }) {
  const shown = qtyToInput(item.stock_qty);
  const [value, setValue] = useState(shown);
  const [synced, setSynced] = useState(shown);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [pending, start] = useTransition();
  // un arrivo o una produzione cambiano la giacenza dal server: il campo la segue
  if (synced !== shown) {
    setSynced(shown);
    setValue(shown);
  }
  const save = () => {
    if (value.trim() === shown) return;
    start(async () => {
      const r = await countAction(item.id, { counted: value, note: "" });
      if (!r.ok) {
        setStatus("error");
        toast.error(r.error);
        return;
      }
      setStatus("saved");
    });
  };
  return (
    <div className="flex shrink-0 flex-col items-start gap-0.5">
      <div className="flex items-center gap-1.5">
        <Input
          aria-label={`Giacenza di ${item.name} (${UNIT_LABELS[item.unit]})`}
          inputMode="decimal"
          value={value}
          disabled={pending}
          onChange={(e) => {
            setValue(e.target.value);
            setStatus("idle");
          }}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className={cn(
            "w-24 text-right font-semibold tabular-nums",
            item.stock_qty <= 0 && "text-mattone",
          )}
        />
        <span className="min-w-8 text-sm text-muted-foreground">{UNIT_LABELS[item.unit]}</span>
      </div>
      <span aria-live="polite" className="h-4 text-xs text-muted-foreground">
        {pending
          ? "Salvo…"
          : status === "saved"
            ? "Salvato"
            : status === "error"
              ? "Non salvato"
              : ""}
      </span>
    </div>
  );
}

/** Modulo comune dei movimenti: un campo quantità, nota facoltativa, salva/annulla. */
function MovementForm({
  item,
  title,
  amountLabel,
  defaultAmount,
  submitLabel,
  extra,
  send,
  success,
  onDone,
}: {
  item: CostItem;
  title: string;
  amountLabel: string;
  defaultAmount?: string;
  submitLabel: string;
  extra?: React.ReactNode;
  send: (amount: string, note: string) => Promise<ActionResult>;
  success: string;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = `mov-${item.id}`;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await send(String(fd.get("amount") ?? ""), String(fd.get("note") ?? ""));
          if (!r.ok) {
            setError(r.error);
            return;
          }
          toast.success(success);
          onDone();
        });
      }}
    >
      <p className="font-medium">
        {title}: {item.name}{" "}
        <span className="font-normal text-muted-foreground">
          (in giacenza {formatAmount(item.stock_qty, item.unit)})
        </span>
      </p>
      <div className={cn("grid gap-3", extra ? "grid-cols-2" : "sm:max-w-xs")}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-amount`}>{amountLabel}</Label>
          <Input
            id={`${id}-amount`}
            name="amount"
            inputMode="decimal"
            defaultValue={defaultAmount}
            required
            autoFocus
          />
        </div>
        {extra}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-note`}>
          Nota <span className="font-normal text-muted-foreground">(facoltativa)</span>
        </Label>
        <Input id={`${id}-note`} name="note" maxLength={200} />
      </div>
      {error ? (
        <p role="alert" className={ERROR_CLASS}>
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvataggio…" : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

function ArrivalForm({ item, onDone }: { item: CostItem; onDone: () => void }) {
  const [mode, setMode] = useState<"packs" | "units">("packs");
  return (
    <MovementForm
      item={item}
      title="Arrivato"
      amountLabel="Quantità"
      submitLabel="Registra arrivo"
      success={`Arrivo registrato: ${item.name}`}
      onDone={onDone}
      send={(amount, note) => arrivalAction(item.id, { amount, mode, note })}
      extra={
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`arr-${item.id}-mode`}>In</Label>
          <select
            id={`arr-${item.id}-mode`}
            className={SELECT_CLASS}
            value={mode}
            onChange={(e) => setMode(e.target.value as "packs" | "units")}
          >
            <option value="packs">confezioni da {formatAmount(item.pack_qty, item.unit)}</option>
            <option value="units">{UNIT_LABELS[item.unit]}</option>
          </select>
        </div>
      }
    />
  );
}

function UseForm({ item, onDone }: { item: CostItem; onDone: () => void }) {
  return (
    <MovementForm
      item={item}
      title="Usato per altro"
      amountLabel={`Quantità usata (${UNIT_LABELS[item.unit]})`}
      submitLabel="Togli dalla giacenza"
      success="Giacenza aggiornata"
      onDone={onDone}
      send={(amount, note) => usedElsewhereAction(item.id, { amount, note })}
    />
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
  const [category, setCategory] = useState<MaterialCategory>(item?.category ?? "fragranza");
  const [unit, setUnit] = useState<CostUnit>(item?.unit ?? CATEGORY_DEFAULT_UNIT.fragranza);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const submit = (form: HTMLFormElement) =>
    start(async () => {
      const data = Object.fromEntries(
        [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
      );
      const r = await saveMaterialAction(item?.id ?? null, data);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(item ? "Materia prima aggiornata" : "Materia prima aggiunta");
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!item) return;
      const r = await deleteMaterialAction(item.id);
      if (!r.ok) {
        setError(r.error);
        setConfirmDelete(false);
        return;
      }
      toast.success("Materia prima eliminata");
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
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("name")}>Nome</Label>
          <Input
            id={field("name")}
            name="name"
            defaultValue={item?.name}
            placeholder="Lavanda"
            maxLength={80}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("category")}>Categoria</Label>
          <select
            id={field("category")}
            name="category"
            className={SELECT_CLASS}
            value={category}
            onChange={(e) => {
              const c = e.target.value as MaterialCategory;
              setCategory(c);
              if (!item) setUnit(CATEGORY_DEFAULT_UNIT[c]);
            }}
          >
            {MATERIAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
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
            Link al prodotto{" "}
            <span className="font-normal text-muted-foreground">(facoltativo)</span>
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
      {item ? null : (
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <Label htmlFor={field("initialStock")}>
            Giacenza attuale ({UNIT_LABELS[unit]}){" "}
            <span className="font-normal text-muted-foreground">(facoltativa)</span>
          </Label>
          <Input id={field("initialStock")} name="initialStock" inputMode="decimal" />
        </div>
      )}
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
          className={TEXTAREA_CLASS}
        />
      </div>

      {error ? (
        <p role="alert" className={ERROR_CLASS}>
          {error}
        </p>
      ) : null}
      {confirmDelete ? (
        <div className="flex flex-col gap-2 rounded-md bg-mattone-chiaro px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-mattone">Eliminare «{item?.name}» e il suo storico?</p>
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
          {pending ? "Salvataggio…" : item ? "Salva" : "Aggiungi materia prima"}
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
            Elimina materia prima
          </Button>
        ) : null}
      </div>
      {item && used ? (
        <p className="text-xs text-muted-foreground">
          Usata in una formula o in una produzione: non si può eliminare.
        </p>
      ) : null}
    </form>
  );
}
