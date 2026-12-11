"use client";

import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CATEGORY_LABELS,
  formatAmount,
  qtyToInput,
  STOCK_CATEGORIES,
  STOCK_UNITS,
  STOCK_USES,
  USE_LABELS,
  type StockCategory,
  type StockItem,
} from "@/lib/stock";
import { cn } from "@/lib/utils";
import {
  correctStockAction,
  deleteStockItemAction,
  receiveStockAction,
  saveStockItemAction,
} from "./actions";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";
type Filter = "tutti" | "candele" | "spray";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "tutti", label: "Tutti" },
  { key: "candele", label: "Candele" },
  { key: "spray", label: "Spray" },
];

/** Magazzino: ricerca, filtro per uso, tre gruppi, giacenza in sola lettura con Arrivati e Correggi. */
export function StockList({ items, usedIds }: { items: readonly StockItem[]; usedIds: number[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("tutti");
  const [adding, setAdding] = useState(false);
  const used = new Set(usedIds);
  const q = query.trim().toLowerCase();
  const visible = items.filter(
    (i) =>
      (filter === "tutti" || i.uses === "entrambi" || i.uses === filter) &&
      (q === "" ||
        i.name.toLowerCase().includes(q) ||
        (i.original_name ?? "").toLowerCase().includes(q)),
  );

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          type="search"
          aria-label="Cerca nel magazzino"
          placeholder="Cerca per nome o nome originale"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="sm:max-w-xs"
        />
        <div role="radiogroup" aria-label="Uso" className="flex gap-1">
          {FILTERS.map((f) => (
            <Button
              key={f.key}
              role="radio"
              aria-checked={filter === f.key}
              variant={filter === f.key ? "default" : "outline"}
              size="sm"
              className="max-sm:h-10 max-sm:flex-1"
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {STOCK_CATEGORIES.map((c) => {
        const inCat = visible.filter((i) => i.category === c);
        if (inCat.length === 0) return null;
        return (
          <Section key={c} id={c} title={`${CATEGORY_LABELS[c]} (${inCat.length})`}>
            <ul className="rounded-lg border border-linea bg-card">
              {inCat.map((item) => (
                <StockRow key={item.id} item={item} used={used.has(item.id)} />
              ))}
            </ul>
          </Section>
        );
      })}
      {visible.length === 0 ? (
        <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
          {items.length === 0
            ? "Il magazzino è vuoto: aggiungi il primo elemento."
            : "Nessun elemento trovato."}
        </p>
      ) : null}

      {adding ? (
        <div className="rounded-lg border border-linea bg-card p-4 md:p-5">
          <ItemForm item={null} used={false} onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11 max-sm:w-full"
          onClick={() => setAdding(true)}
        >
          Nuovo elemento
        </Button>
      )}
    </div>
  );
}

type Mode = "view" | "edit" | "correct";

function StockRow({ item, used }: { item: StockItem; used: boolean }) {
  const [mode, setMode] = useState<Mode>("view");
  if (mode === "edit") {
    return (
      <li className="border-t border-linea px-4 py-3 first:border-t-0">
        <ItemForm item={item} used={used} onDone={() => setMode("view")} />
      </li>
    );
  }
  const details = [
    USE_LABELS[item.uses],
    item.category === "fragranze" ? item.original_name : null,
    item.category === "fragranze" ? item.supplier : null,
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-3 border-t border-linea px-4 py-3 first:border-t-0 lg:flex-row lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{item.name}</span>
        <span className="text-xs text-muted-foreground">
          {details.join(" · ")}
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
        {item.note ? <span className="text-xs text-muted-foreground">{item.note}</span> : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <span
          className={cn(
            "flex h-10 min-w-24 items-center justify-end rounded-md bg-muted px-3 font-semibold tabular-nums",
            item.stock_qty <= 0 && "text-muted-foreground",
          )}
          aria-label={`Giacenza di ${item.name}`}
        >
          {formatAmount(item.stock_qty, item.unit)}
        </span>
        {mode === "correct" ? (
          <CorrectForm item={item} onDone={() => setMode("view")} />
        ) : (
          <>
            <ArrivalForm item={item} />
            <div className="flex gap-2 [&>button]:max-sm:h-10 [&>button]:max-sm:flex-1">
              <Button variant="outline" size="sm" onClick={() => setMode("correct")}>
                Correggi
              </Button>
              <Button variant="outline" size="sm" onClick={() => setMode("edit")}>
                Modifica
              </Button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

/** "Arrivati" + Carica: aggiunge alla giacenza. */
function ArrivalForm({ item }: { item: StockItem }) {
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const r = await receiveStockAction(item.id, value);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`${item.name}: +${value.trim()} ${item.unit}`);
      setValue("");
    });
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="relative">
        <Input
          aria-label={`Arrivati di ${item.name}`}
          placeholder="Arrivati"
          inputMode="decimal"
          value={value}
          disabled={pending}
          onChange={(e) => setValue(e.target.value)}
          className="w-32 pr-9 text-right tabular-nums"
        />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
          {item.unit}
        </span>
      </div>
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="max-sm:h-10"
        disabled={pending || value.trim() === ""}
      >
        Carica
      </Button>
    </form>
  );
}

/** Correggi: si scrive la giacenza vera e si conferma. */
function CorrectForm({ item, onDone }: { item: StockItem; onDone: () => void }) {
  const [value, setValue] = useState(qtyToInput(item.stock_qty));
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const r = await correctStockAction(item.id, value);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`${item.name}: giacenza corretta`);
      onDone();
    });
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Input
        aria-label={`Giacenza vera di ${item.name}`}
        inputMode="decimal"
        value={value}
        disabled={pending}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        className="w-32 text-right tabular-nums"
      />
      <div className="flex gap-2 [&>button]:max-sm:h-10 [&>button]:max-sm:flex-1">
        <Button type="submit" size="sm" disabled={pending}>
          Salva giacenza
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onDone}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

function ItemForm({
  item,
  used,
  onDone,
}: {
  item: StockItem | null;
  used: boolean;
  onDone: () => void;
}) {
  const key = item?.id ?? "new";
  const field = (id: string) => `magazzino-${key}-${id}`;
  const [category, setCategory] = useState<StockCategory>(item?.category ?? "accessori");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const isFragrance = category === "fragranze";

  const submit = (form: HTMLFormElement) =>
    start(async () => {
      const data = Object.fromEntries(
        [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
      );
      const r = await saveStockItemAction(item?.id ?? null, data);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(item ? "Elemento aggiornato" : "Elemento aggiunto");
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!item) return;
      const r = await deleteStockItemAction(item.id);
      if (!r.ok) {
        setError(r.error);
        setConfirmDelete(false);
        return;
      }
      toast.success("Elemento eliminato");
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
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("name")}>Nome</Label>
          <Input id={field("name")} name="name" defaultValue={item?.name} maxLength={80} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("category")}>Categoria</Label>
          <select
            id={field("category")}
            name="category"
            className={SELECT_CLASS}
            value={category}
            onChange={(e) => setCategory(e.target.value as StockCategory)}
          >
            {STOCK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("unit")}>Unità</Label>
          {isFragrance ? (
            <>
              <input type="hidden" name="unit" value="g" />
              <p id={field("unit")} className="flex h-10 items-center text-sm">
                g (le fragranze si contano in grammi)
              </p>
            </>
          ) : (
            <select
              id={field("unit")}
              name="unit"
              className={SELECT_CLASS}
              defaultValue={item?.unit ?? "pz"}
            >
              {STOCK_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
          {item && !isFragrance ? (
            <p className="text-xs text-muted-foreground">
              Cambiare l&apos;unità non converte la giacenza: correggila dopo.
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("uses")}>Uso</Label>
          <select
            id={field("uses")}
            name="uses"
            className={SELECT_CLASS}
            defaultValue={item?.uses ?? "entrambi"}
          >
            {STOCK_USES.map((u) => (
              <option key={u} value={u}>
                {USE_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
        {isFragrance ? (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("originalName")}>
                Nome originale{" "}
                <span className="font-normal text-muted-foreground">(facoltativo)</span>
              </Label>
              <Input
                id={field("originalName")}
                name="originalName"
                defaultValue={item?.original_name ?? ""}
                maxLength={120}
              />
            </div>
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
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor={field("url")}>
                Link al prodotto{" "}
                <span className="font-normal text-muted-foreground">(facoltativo)</span>
              </Label>
              <Input
                id={field("url")}
                name="url"
                type="url"
                defaultValue={item?.url ?? ""}
                maxLength={500}
                placeholder="https://"
              />
            </div>
          </>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("note")}>
          Note <span className="font-normal text-muted-foreground">(facoltative)</span>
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
        {item ? (
          used ? (
            <p className="self-center text-xs text-muted-foreground">
              Usato in una formula o nella produzione: non si può eliminare.
            </p>
          ) : confirmDelete ? (
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
              Conferma eliminazione
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="text-mattone sm:ml-auto"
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
