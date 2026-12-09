"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatQty, UNIT_LABELS, type ProductAnalysis, type Scenario } from "@/lib/costs";
import { centsToInput, formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { deleteCostProductAction, saveCostProductAction } from "./actions";

const euro = (cents: number) => formatEuro(cents).replace("-", "−");
const pct = (n: number) => `${String(n).replace(".", ",").replace("-", "−")}%`;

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
  margins,
  regime,
}: {
  analysis: ProductAnalysis;
  margins: Margins;
  regime: "privato" | "forfettario";
}) {
  const [editing, setEditing] = useState(false);
  const p = a.product;

  if (editing) {
    return (
      <div className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
        <h2 className="text-lg font-semibold">Modifica {p.name}</h2>
        <ProductForm analysis={a} onDone={() => setEditing(false)} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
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
            <tr key={l.key} className="border-t border-linea first:border-t-0">
              <td className="py-1.5 pr-2">
                {l.name}
                <span className="text-muted-foreground">
                  {" "}
                  · {formatQty(l.qty)} {UNIT_LABELS[l.unit]}
                </span>
                {l.warning ? <span className="block text-xs text-ambra">{l.warning}</span> : null}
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
      <Link
        href="/produzione#formule"
        className="-mt-2 self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
      >
        Modifica la formula in Produzione
      </Link>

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
    </div>
  );
}

function ProductForm({ analysis: a, onDone }: { analysis: ProductAnalysis; onDone: () => void }) {
  const p = a.product;
  const key = p.id;
  const [name, setName] = useState(p.name);
  const [description, setDescription] = useState(p.description ?? "");
  const [price, setPrice] = useState(centsToInput(p.sale_price_cents));
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      const r = await saveCostProductAction(p.id, { name, description, price });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(`${name.trim()}: modifiche salvate`);
      onDone();
    });

  const remove = () =>
    start(async () => {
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
      <p className="text-xs text-muted-foreground">
        Le quantità della formula si cambiano in{" "}
        <Link href="/produzione#formule" className="underline underline-offset-2">
          Produzione
        </Link>
        .
      </p>

      {error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {error}
        </p>
      ) : null}
      {confirmDelete ? (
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
          {pending ? "Salvataggio…" : "Salva"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
        {!confirmDelete ? (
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
