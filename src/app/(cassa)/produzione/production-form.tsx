"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CostItem, CostProduct } from "@/lib/costs";
import type { ProductionRow } from "@/lib/materials-repo";
import { formatEventDateShort } from "@/lib/time";
import { cancelProductionAction, productionAction, type ShortageView } from "./actions";

export type FormulaOption = CostProduct & { needsFragrance: boolean };

/** Registra una produzione: scala dalle giacenze le materie prime della formula. */
export function ProductionForm({
  formulas,
  fragrances,
  onClose,
}: {
  formulas: FormulaOption[];
  fragrances: CostItem[];
  onClose: () => void;
}) {
  const [productId, setProductId] = useState(formulas[0]?.id ?? 0);
  const [fragranceId, setFragranceId] = useState("");
  const [qty, setQty] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [short, setShort] = useState<ShortageView[] | null>(null);
  const [pending, start] = useTransition();
  const formula = formulas.find((f) => f.id === productId);

  const reset = () => {
    setShort(null);
    setError(null);
  };

  const send = (force: boolean) =>
    start(async () => {
      const r = await productionAction({ productId, fragranceId, qty, force });
      if (r.ok) {
        toast.success("Produzione registrata: giacenze aggiornate");
        setQty("");
        reset();
        return;
      }
      setError(r.error);
      setShort("shortages" in r ? r.shortages : null);
    });

  if (formulas.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Aggiungi prima una formula.
      </p>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-linea bg-card p-4 md:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        send(false);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prod-formula">Formula</Label>
          <select
            id="prod-formula"
            className={SELECT_CLASS}
            value={productId}
            onChange={(e) => {
              setProductId(Number(e.target.value));
              reset();
            }}
          >
            {formulas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prod-fragranza">Fragranza</Label>
          <select
            id="prod-fragranza"
            className={SELECT_CLASS}
            value={formula?.needsFragrance ? fragranceId : ""}
            disabled={!formula?.needsFragrance}
            onChange={(e) => {
              setFragranceId(e.target.value);
              reset();
            }}
          >
            <option value="">{formula?.needsFragrance ? "Scegli…" : "Non serve"}</option>
            {fragrances.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prod-qty">Pezzi</Label>
          <Input
            id="prod-qty"
            inputMode="numeric"
            value={qty}
            onChange={(e) => {
              setQty(e.target.value);
              reset();
            }}
            required
          />
        </div>
      </div>
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone"
        >
          <p>{error}</p>
          {short ? (
            <>
              <ul className="list-inside list-disc">
                {short.map((s) => (
                  <li key={s.name}>
                    {s.name}: servono {s.need}, in giacenza {s.stock}
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="outline"
                className="self-start max-sm:h-11"
                onClick={() => send(true)}
                disabled={pending}
              >
                Registra comunque
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          {pending ? "Registrazione…" : "Registra produzione"}
        </Button>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          Chiudi
        </Button>
      </div>
    </form>
  );
}

/** Ultime produzioni, annullabili con conferma (le materie prime tornano). */
export function RecentProductions({ rows }: { rows: ProductionRow[] }) {
  const [confirm, setConfirm] = useState<number | null>(null);
  const [pending, start] = useTransition();
  if (rows.length === 0) return null;
  const cancel = (id: number) =>
    start(async () => {
      const r = await cancelProductionAction(id);
      if (!r.ok) toast.error(r.error);
      else toast.success("Produzione annullata: materie prime restituite");
      setConfirm(null);
    });
  return (
    <ul className="flex flex-col rounded-lg border border-linea bg-card text-sm">
      {rows.map((p) => (
        <li
          key={p.id}
          className="flex flex-col gap-2 border-b border-linea px-4 py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className={p.cancelled_at ? "text-muted-foreground line-through" : ""}>
            {p.qty} × {p.product_name}
            {p.fragrance_name ? ` · ${p.fragrance_name}` : ""}
            <span className="text-xs text-muted-foreground">
              {" "}
              · {formatEventDateShort(p.created_at.slice(0, 10))}
              {p.created_by_name ? ` · ${p.created_by_name}` : ""}
            </span>
          </span>
          {p.cancelled_at ? (
            <span className="text-xs text-muted-foreground">annullata</span>
          ) : confirm === p.id ? (
            <span className="flex gap-2 [&>button]:max-sm:h-11 [&>button]:max-sm:flex-1">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => cancel(p.id)}
                disabled={pending}
              >
                Annulla produzione
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirm(null)}
                disabled={pending}
              >
                No
              </Button>
            </span>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="self-start max-sm:h-10"
              onClick={() => setConfirm(p.id)}
            >
              Annulla
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
