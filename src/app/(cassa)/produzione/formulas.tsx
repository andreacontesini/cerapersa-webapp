"use client";

import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  categoryCost,
  qtyToInput,
  UNIT_LABELS,
  type CostItem,
  type CostProduct,
  type CostUnit,
  type RecipeLine,
} from "@/lib/costs";
import { CATEGORY_LABELS, MATERIAL_CATEGORIES } from "@/lib/material-categories";
import { deleteFormulaAction, saveFormulaAction } from "./actions";
import { formatAmount } from "./format";

const FRAGRANCE_LABEL = "Fragranza (scelta in produzione)";

/** Riga del modulo: una voce precisa o la fragranza generica. */
type FormLine = { itemId?: number; category?: "fragranza"; qty: string };
const lineKey = (l: { itemId?: number | null; category?: string | null }) =>
  l.itemId ? `i:${l.itemId}` : `c:${l.category}`;

/** Unità della riga fragranza: quella delle fragranze (g se non ce ne sono). */
const fragranceUnit = (items: CostItem[]): CostUnit => categoryCost(items, "fragranza").unit;

/** Formule: righe per un pezzo, modifica, nuova formula. */
export function Formulas({
  products,
  recipe,
  items,
}: {
  products: CostProduct[];
  recipe: RecipeLine[];
  items: CostItem[];
}) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const byId = new Map(items.map((i) => [i.id, i]));

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {products.map((p) => {
          const lines = recipe.filter((l) => l.product_id === p.id);
          if (editing === p.id) {
            return (
              <li
                key={p.id}
                className="rounded-lg border border-linea bg-card p-4 md:col-span-2 md:p-5 xl:col-span-3"
              >
                <FormulaForm
                  product={p}
                  lines={lines}
                  items={items}
                  onDone={() => setEditing(null)}
                />
              </li>
            );
          }
          return (
            <li
              key={p.id}
              className="flex flex-col gap-3 rounded-lg border border-linea bg-card px-4 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium">{p.name}</span>
                  {p.description ? (
                    <span className="text-xs text-muted-foreground">{p.description}</span>
                  ) : null}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="max-sm:h-10"
                  onClick={() => setEditing(p.id)}
                >
                  Modifica
                </Button>
              </div>
              <ul className="flex flex-col text-sm">
                {lines.map((l) => {
                  const item = l.item_id !== null ? byId.get(l.item_id) : undefined;
                  const name =
                    l.category === "fragranza" ? FRAGRANCE_LABEL : (item?.name ?? "Voce eliminata");
                  const unit =
                    l.category === "fragranza" ? fragranceUnit(items) : (item?.unit ?? "pz");
                  return (
                    <li
                      key={lineKey({ itemId: l.item_id, category: l.category })}
                      className="flex justify-between gap-3 border-t border-linea py-1.5 first:border-t-0"
                    >
                      <span>{name}</span>
                      <span className="tabular-nums">{formatAmount(l.qty, unit)}</span>
                    </li>
                  );
                })}
                {lines.length === 0 ? (
                  <li className="text-muted-foreground">Nessuna riga.</li>
                ) : null}
              </ul>
            </li>
          );
        })}
      </ul>
      {editing === "new" ? (
        <div className="rounded-lg border border-linea bg-card p-4 md:p-5">
          <FormulaForm product={null} lines={[]} items={items} onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11"
          onClick={() => setEditing("new")}
        >
          <Plus aria-hidden /> Nuova formula
        </Button>
      )}
    </div>
  );
}

function FormulaForm({
  product: p,
  lines: initial,
  items,
  onDone,
}: {
  /** null: nuova formula */
  product: CostProduct | null;
  lines: RecipeLine[];
  items: CostItem[];
  onDone: () => void;
}) {
  const key = p?.id ?? "new";
  const [name, setName] = useState(p?.name ?? "");
  const [description, setDescription] = useState(p?.description ?? "");
  const [price, setPrice] = useState("");
  const [lines, setLines] = useState<FormLine[]>(
    initial.map((l) =>
      l.category === "fragranza"
        ? { category: "fragranza", qty: qtyToInput(l.qty) }
        : { itemId: l.item_id ?? undefined, qty: qtyToInput(l.qty) },
    ),
  );
  const [toAdd, setToAdd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const byId = new Map(items.map((i) => [i.id, i]));
  const present = new Set(lines.map(lineKey));
  const hasFragrance = present.has("c:fragranza");

  const save = () =>
    start(async () => {
      const r = await saveFormulaAction(p?.id ?? null, { name, description, price, lines });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(p ? `${name.trim()}: formula salvata` : `${name.trim()} aggiunta`);
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!p) return;
      const r = await deleteFormulaAction(p.id);
      if (!r.ok) {
        setError(r.error);
        setConfirmDelete(false);
        return;
      }
      toast.success(`${p.name} eliminata`);
      onDone();
    });

  const add = () => {
    if (!toAdd) return;
    setLines([
      ...lines,
      toAdd === "c:fragranza"
        ? { category: "fragranza", qty: "1" }
        : { itemId: Number(toAdd.slice(2)), qty: "1" },
    ]);
    setToAdd("");
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h3 className="text-lg font-semibold">{p ? `Modifica ${p.name}` : "Nuova formula"}</h3>
      <div className={p ? "flex flex-col gap-1.5" : "grid gap-3 sm:grid-cols-[1fr_8rem]"}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`formula-name-${key}`}>Nome</Label>
          <Input
            id={`formula-name-${key}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Candela 30 cl"
            maxLength={60}
            required
          />
        </div>
        {p ? null : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`formula-price-${key}`}>Prezzo (€)</Label>
            <Input
              id={`formula-price-${key}`}
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="18,00"
              required
            />
          </div>
        )}
      </div>
      {p ? null : (
        <p className="-mt-2 text-xs text-muted-foreground">
          Prezzo di vendita: poi si cambia in Margini.
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`formula-description-${key}`}>
          Descrizione <span className="font-normal text-muted-foreground">(facoltativa)</span>
        </Label>
        <textarea
          id={`formula-description-${key}`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={160}
          rows={2}
          className={TEXTAREA_CLASS}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-foreground/90">Per un pezzo</legend>
        {lines.map((l, idx) => {
          const item = l.itemId ? byId.get(l.itemId) : undefined;
          const k = lineKey(l);
          const unit = l.category ? fragranceUnit(items) : (item?.unit ?? "pz");
          return (
            <div key={k} className="grid grid-cols-[1fr_7rem_auto] items-center gap-2">
              <label htmlFor={`qty-${key}-${k}`} className="text-sm">
                {l.category ? FRAGRANCE_LABEL : (item?.name ?? "Voce eliminata")}
              </label>
              <div className="relative">
                <Input
                  id={`qty-${key}-${k}`}
                  inputMode="decimal"
                  value={l.qty}
                  className="pr-12 text-right"
                  onChange={(e) =>
                    setLines(lines.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))
                  }
                />
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
                  {UNIT_LABELS[unit]}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="max-md:h-10"
                onClick={() => setLines(lines.filter((_, i) => i !== idx))}
              >
                Togli
              </Button>
            </div>
          );
        })}
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aggiungi le materie prime che servono per un pezzo.
          </p>
        ) : null}
        <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
          <select
            aria-label="Riga da aggiungere"
            className={SELECT_CLASS}
            value={toAdd}
            onChange={(e) => setToAdd(e.target.value)}
          >
            <option value="">Aggiungi una riga…</option>
            {hasFragrance ? null : <option value="c:fragranza">{FRAGRANCE_LABEL}</option>}
            {MATERIAL_CATEGORIES.map((c) => {
              const free = items.filter((i) => i.category === c && !present.has(`i:${i.id}`));
              if (free.length === 0) return null;
              return (
                <optgroup key={c} label={CATEGORY_LABELS[c]}>
                  {free.map((i) => (
                    <option key={i.id} value={`i:${i.id}`}>
                      {i.name}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
          <Button
            type="button"
            variant="outline"
            className="max-md:h-10"
            disabled={!toAdd}
            onClick={add}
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
      {confirmDelete && p ? (
        <div className="flex flex-col gap-2 rounded-md bg-mattone-chiaro px-3 py-2.5">
          <p className="text-sm text-mattone">
            Eliminare «{p.name}» con la sua formula? Le materie prime restano.
          </p>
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
          {pending ? "Salvataggio…" : p ? "Salva" : "Aggiungi formula"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
        {p && !confirmDelete ? (
          <Button
            type="button"
            variant="outline"
            className="text-mattone sm:ml-auto"
            onClick={() => setConfirmDelete(true)}
            disabled={pending}
          >
            Elimina formula
          </Button>
        ) : null}
      </div>
    </form>
  );
}
