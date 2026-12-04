"use client";

import { TriangleAlert } from "lucide-react";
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
import { saveCostProductAction } from "./actions";

const euro = (cents: number) => formatEuro(cents).replace("-", "−");
const pct = (n: number) => `${String(n).replace(".", ",").replace("-", "−")}%`;

export const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-md border border-input bg-white px-2.5 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-base";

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

/** Scheda di un tipo di prodotto: costo voce per voce, guadagno e avviso sul prezzo. */
export function ProductCard({
  analysis: a,
  items,
  minMarginPct,
  regime,
}: {
  analysis: ProductAnalysis;
  items: CostItem[];
  minMarginPct: number;
  regime: "privato" | "forfettario";
}) {
  const [editing, setEditing] = useState(false);
  const p = a.product;

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-semibold">{p.name}</h2>
          {p.description ? <p className="text-sm text-muted-foreground">{p.description}</p> : null}
        </div>
        {!editing ? (
          <Button
            variant="outline"
            size="sm"
            className="self-start max-sm:h-10"
            onClick={() => setEditing(true)}
          >
            Modifica
          </Button>
        ) : null}
      </header>

      {editing ? (
        <ProductForm analysis={a} items={items} onDone={() => setEditing(false)} />
      ) : (
        <>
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

          {a.low ? (
            <div
              role="status"
              className="flex gap-2.5 rounded-md bg-ambra-chiara px-3 py-2.5 text-sm text-foreground"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-ambra" />
              <div className="flex flex-col gap-1">
                <p className="font-medium">
                  Prezzo basso: margine {pct(a.current.marginPct)}, sotto il minimo del{" "}
                  {pct(minMarginPct)}.
                </p>
                {a.recommendedCents !== null ? (
                  <p>
                    Prezzo consigliato <strong>{euro(a.recommendedCents)}</strong>.
                    {a.biggest
                      ? ` Oppure abbassa il costo: «${a.biggest.name}» pesa il ${a.biggest.sharePct}% (${euro(a.biggest.costCents)} a pezzo).`
                      : ""}
                  </p>
                ) : (
                  <p>Con queste tasse il margine minimo non è raggiungibile: abbassa i costi.</p>
                )}
                {a.current.netCents < 0 ? (
                  <p>Sotto {euro(a.breakEvenCents)} vendi in perdita.</p>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="text-sm text-salvia-scura">
              Prezzo giusto: margine sopra il minimo del {pct(minMarginPct)}.
            </p>
          )}
        </>
      )}
    </article>
  );
}

function ProductForm({
  analysis: a,
  items,
  onDone,
}: {
  analysis: ProductAnalysis;
  items: CostItem[];
  onDone: () => void;
}) {
  const p = a.product;
  const [price, setPrice] = useState(centsToInput(p.sale_price_cents));
  const [lines, setLines] = useState(
    // ordine della ricetta come nella scheda (dalla voce più cara)
    a.lines.map((l) => ({ itemId: l.itemId, qty: qtyToInput(l.qty) })),
  );
  const [newItem, setNewItem] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byId = new Map(items.map((i) => [i.id, i]));
  const free = items.filter((i) => !lines.some((l) => l.itemId === i.id));

  const save = () =>
    start(async () => {
      const r = await saveCostProductAction(p.id, { price, lines });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(`${p.name}: modifiche salvate`);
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
      <div className="flex flex-col gap-1.5 sm:max-w-40">
        <Label htmlFor={`price-${p.id}`}>Prezzo di vendita (€)</Label>
        <Input
          id={`price-${p.id}`}
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          required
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
              <label htmlFor={`qty-${p.id}-${l.itemId}`} className="text-sm">
                {item?.name ?? "Voce eliminata"}
              </label>
              <div className="relative">
                <Input
                  id={`qty-${p.id}-${l.itemId}`}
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
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvataggio…" : "Salva"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
      </div>
    </form>
  );
}
