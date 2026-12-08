"use client";

import { CircleCheck, Plus, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatQty,
  qtyToInput,
  UNIT_LABELS,
  type CostItem,
  type ProductAnalysis,
  type Scenario,
} from "@/lib/costs";
import { centsToInput, formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { deleteCostProductAction, saveCostProductAction } from "./actions";

const euro = (cents: number) => formatEuro(cents).replace("-", "−");
const pct = (n: number) => `${String(n).replace(".", ",").replace("-", "−")}%`;

export const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-md border border-input bg-white px-2.5 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-base";

const TEXTAREA_CLASS =
  "w-full rounded-md border border-input bg-white px-3 py-2 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-base";

export interface Margins {
  target: number;
  promo: number;
}

function ScenarioBox({
  title,
  s,
  active,
  showTax,
}: {
  title: string;
  s: Scenario;
  active: boolean;
  showTax: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-md border px-3 py-2",
        active ? "border-antracite/40 bg-white" : "border-linea bg-crema/60",
      )}
    >
      <span className="text-xs text-muted-foreground">{title}</span>
      <span className={cn("text-lg font-semibold tabular-nums", s.netCents < 0 && "text-mattone")}>
        {euro(s.netCents)}
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        margine {pct(s.marginPct)}
        {showTax ? ` · tasse ${euro(s.taxCents)}` : ""}
      </span>
    </div>
  );
}

const STATUS = {
  ok: { label: "Prezzo giusto", box: "bg-salvia-chiara", icon: "text-salvia-scura" },
  low: { label: "Prezzo un po' basso", box: "bg-ambra-chiara", icon: "text-ambra" },
  "too-low": { label: "Prezzo troppo basso", box: "bg-mattone-chiaro", icon: "text-mattone" },
} as const;

/** Consiglio sul prezzo: stato, prezzo consigliato e fino a dove scendere in promozione. */
function PriceAdvice({ a, margins }: { a: ProductAnalysis; margins: Margins }) {
  const st = STATUS[a.status];
  const Icon = a.status === "ok" ? CircleCheck : TriangleAlert;
  const price = a.product.sale_price_cents;
  return (
    <div className={cn("flex flex-col gap-2 rounded-md px-3 py-2.5 text-sm", st.box)}>
      <p className="flex items-center gap-2 font-medium">
        <Icon aria-hidden className={cn("size-4 shrink-0", st.icon)} />
        {st.label}
        <span className="font-normal text-foreground/70">· margine {pct(a.current.marginPct)}</span>
      </p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5">
        <dt className="text-xs text-foreground/70" title={`Margine ${margins.target}%`}>
          Consigliato
        </dt>
        <dt className="text-xs text-foreground/70" title={`Margine ${margins.promo}%`}>
          Minimo in promozione
        </dt>
        <dd className="text-base font-semibold tabular-nums">
          {a.recommendedCents !== null ? euro(a.recommendedCents) : "—"}
        </dd>
        <dd className="text-base font-semibold tabular-nums">
          {a.promoFloorCents !== null ? euro(a.promoFloorCents) : "—"}
          {a.maxDiscountPct !== null && a.promoFloorCents !== null ? (
            <span className="block text-xs font-normal text-foreground/70 sm:ml-1 sm:inline">
              {a.promoFloorCents < price ? `sconto max ${a.maxDiscountPct}%` : "niente sconti"}
            </span>
          ) : null}
        </dd>
      </dl>
      {a.status !== "ok" && a.biggest ? (
        <p className="text-xs text-foreground/80">
          Oppure abbassa il costo: «{a.biggest.name}» pesa il {a.biggest.sharePct}% (
          {euro(a.biggest.costCents)} a pezzo).
          {a.current.netCents < 0 ? ` Sotto ${euro(a.breakEvenCents)} vendi in perdita.` : ""}
        </p>
      ) : null}
    </div>
  );
}

/** Scheda di un tipo di prodotto: costo voce per voce, guadagno e consiglio sul prezzo. */
export function ProductCard({
  analysis: a,
  items,
  margins,
  regime,
}: {
  analysis: ProductAnalysis;
  items: CostItem[];
  margins: Margins;
  regime: "privato" | "forfettario";
}) {
  const [editing, setEditing] = useState(false);
  const p = a.product;

  if (editing) {
    return (
      <article className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
        <h2 className="text-lg font-semibold">Modifica {p.name}</h2>
        <ProductForm analysis={a} items={items} onDone={() => setEditing(false)} />
      </article>
    );
  }

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-semibold">{p.name}</h2>
          {p.description ? <p className="text-sm text-muted-foreground">{p.description}</p> : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="self-start max-sm:h-10"
          onClick={() => setEditing(true)}
        >
          Modifica
        </Button>
      </header>

      <dl className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">Prezzo di vendita</dt>
          <dd className="text-2xl font-semibold tabular-nums">{euro(p.sale_price_cents)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">Costo di produzione</dt>
          <dd className="text-2xl font-semibold tabular-nums">{euro(a.costCents)}</dd>
        </div>
      </dl>

      <table className="w-full text-sm">
        <caption className="sr-only">Costo voce per voce</caption>
        <tbody>
          {a.lines.map((l) => (
            <tr key={l.itemId} className="border-t border-linea first:border-t-0">
              <td className="py-1.5 pr-2">
                {l.name}
                <span className="text-muted-foreground">
                  {" "}
                  · {formatQty(l.qty)} {UNIT_LABELS[l.unit]}
                </span>
              </td>
              <td className="py-1.5 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                {l.sharePct}%
              </td>
              <td className="w-20 py-1.5 text-right whitespace-nowrap tabular-nums">
                {euro(l.costCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-2">
        <ScenarioBox
          title="Guadagno oggi (senza P.IVA)"
          s={a.today}
          active={regime === "privato"}
          showTax={false}
        />
        <ScenarioBox
          title="In forfettario"
          s={a.forfettario}
          active={regime === "forfettario"}
          showTax
        />
      </div>

      <PriceAdvice a={a} margins={margins} />
    </article>
  );
}

/** Pulsante "Nuovo prodotto" e, aperto, il modulo nella griglia delle schede. */
export function NewProduct({ items }: { items: CostItem[] }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-fumo/60 p-4 text-sm font-medium text-foreground/70 transition-colors hover:border-fumo hover:bg-white/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <Plus aria-hidden className="size-5" />
        Nuovo prodotto
      </button>
    );
  }
  return (
    <article className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      <h2 className="text-lg font-semibold">Nuovo prodotto</h2>
      <ProductForm analysis={null} items={items} onDone={() => setOpen(false)} />
    </article>
  );
}

function ProductForm({
  analysis: a,
  items,
  onDone,
}: {
  /** null: nuovo prodotto */
  analysis: ProductAnalysis | null;
  items: CostItem[];
  onDone: () => void;
}) {
  const p = a?.product ?? null;
  const key = p?.id ?? "new";
  const [name, setName] = useState(p?.name ?? "");
  const [description, setDescription] = useState(p?.description ?? "");
  const [price, setPrice] = useState(p ? centsToInput(p.sale_price_cents) : "");
  const [lines, setLines] = useState(
    // ordine della ricetta come nella scheda (dalla voce più cara)
    a?.lines.map((l) => ({ itemId: l.itemId, qty: qtyToInput(l.qty) })) ?? [],
  );
  const [newItem, setNewItem] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const byId = new Map(items.map((i) => [i.id, i]));
  const free = items.filter((i) => !lines.some((l) => l.itemId === i.id));

  const save = () =>
    start(async () => {
      const r = await saveCostProductAction(p?.id ?? null, { name, description, price, lines });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(p ? `${name.trim()}: modifiche salvate` : `${name.trim()} aggiunto`);
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!p) return;
      const r = await deleteCostProductAction(p.id);
      if (!r.ok) {
        setError(r.error);
        setConfirmDelete(false);
        return;
      }
      toast.success(`${p.name} eliminato`);
      onDone();
    });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`product-name-${key}`}>Nome</Label>
          <Input
            id={`product-name-${key}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Candela mini"
            maxLength={60}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`price-${key}`}>Prezzo (€)</Label>
          <Input
            id={`price-${key}`}
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="18,00"
            required
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`product-description-${key}`}>
          Descrizione <span className="font-normal text-muted-foreground">(facoltativa)</span>
        </Label>
        <textarea
          id={`product-description-${key}`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={160}
          rows={2}
          className={TEXTAREA_CLASS}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-foreground/90">
          Ricetta per un pezzo
        </legend>
        {lines.map((l, idx) => {
          const item = byId.get(l.itemId);
          return (
            <div key={l.itemId} className="grid grid-cols-[1fr_6.5rem_auto] items-center gap-2">
              <label htmlFor={`qty-${key}-${l.itemId}`} className="text-sm">
                {item?.name ?? "Voce eliminata"}
              </label>
              <div className="relative">
                <Input
                  id={`qty-${key}-${l.itemId}`}
                  inputMode="decimal"
                  value={l.qty}
                  className="pr-11 text-right"
                  onChange={(e) =>
                    setLines(lines.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))
                  }
                />
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
                  {item ? UNIT_LABELS[item.unit] : ""}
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
            Aggiungi le voci di costo che servono per un pezzo.
          </p>
        ) : null}
        {free.length > 0 ? (
          <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
            <select
              aria-label="Voce da aggiungere"
              className={SELECT_CLASS}
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
            >
              <option value="">Aggiungi una voce…</option>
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
              disabled={!newItem}
              onClick={() => {
                setLines([...lines, { itemId: Number(newItem), qty: "1" }]);
                setNewItem("");
              }}
            >
              Aggiungi
            </Button>
          </div>
        ) : null}
      </fieldset>

      {error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {error}
        </p>
      ) : null}
      {confirmDelete && p ? (
        <div className="flex flex-col gap-2 rounded-md bg-mattone-chiaro px-3 py-2.5">
          <p className="text-sm text-mattone">
            Eliminare «{p.name}» con la sua ricetta? Le voci di costo restano.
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
          {pending ? "Salvataggio…" : p ? "Salva" : "Aggiungi prodotto"}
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
            Elimina prodotto
          </Button>
        ) : null}
      </div>
    </form>
  );
}
