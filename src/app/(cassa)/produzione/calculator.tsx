"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  calculate,
  fragrancePerPiece,
  fragrancesFor,
  MAX_PIECES,
  type PlanData,
} from "@/lib/production-plan";
import { addToPlanAction } from "./actions";
import { formatAmount } from "./format";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";

/** Prodotto → fragranza adatta → pezzi: quanto serve, poi "Aggiungi al piano". */
export function Calculator({ data }: { data: PlanData }) {
  const products = data.products.filter((p) => data.recipe.some((l) => l.product_id === p.id));
  const [productId, setProductId] = useState<number | null>(products[0]?.id ?? null);
  const [fragranceId, setFragranceId] = useState("");
  const [qty, setQty] = useState("6");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const product = products.find((p) => p.id === productId) ?? null;
  const needsFragrance = product
    ? fragrancePerPiece(product.id, data.recipe, data.items) !== null
    : false;
  const choices = product && needsFragrance ? fragrancesFor(product, data.fragrances) : [];
  const n = /^\d{1,4}$/.test(qty.trim()) ? Number(qty.trim()) : 0;
  const ready =
    product !== null && n >= 1 && n <= MAX_PIECES && (!needsFragrance || fragranceId !== "");
  const result = ready
    ? calculate(product.id, needsFragrance ? Number(fragranceId) : null, n, data)
    : null;

  if (products.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna formula: creala in fondo alla pagina, in Formule.
      </p>
    );
  }

  const add = () =>
    start(async () => {
      if (!product) return;
      const r = await addToPlanAction({
        productId: product.id,
        fragranceId: needsFragrance ? fragranceId : "",
        qty,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setError(null);
      toast.success("Aggiunto al piano");
    });

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr_7rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="calc-prodotto">Prodotto</Label>
          <select
            id="calc-prodotto"
            className={SELECT_CLASS}
            value={productId ?? ""}
            onChange={(e) => {
              setProductId(Number(e.target.value));
              setFragranceId("");
              setError(null);
            }}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="calc-fragranza">Fragranza</Label>
          <select
            id="calc-fragranza"
            className={SELECT_CLASS}
            value={needsFragrance ? fragranceId : ""}
            disabled={!needsFragrance}
            onChange={(e) => {
              setFragranceId(e.target.value);
              setError(null);
            }}
          >
            <option value="">{needsFragrance ? "Scegli…" : "Non serve"}</option>
            {choices.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} · {formatAmount(f.stock_g, "g")} in casa
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="calc-pezzi">Pezzi</Label>
          <Input
            id="calc-pezzi"
            inputMode="numeric"
            value={qty}
            onChange={(e) => {
              setQty(e.target.value);
              setError(null);
            }}
            className="text-right tabular-nums"
          />
        </div>
      </div>

      <div aria-live="polite" className="min-h-16 text-sm">
        {result === null ? (
          <p className="text-muted-foreground">
            Scegli prodotto, fragranza e pezzi: qui vedi quanto serve.
          </p>
        ) : !result.ok ? (
          <p className="text-mattone">{result.error}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {result.value.fragrance ? (
              <li className="font-medium">
                {result.value.fragrance.fragrance.name}:{" "}
                {formatAmount(result.value.fragrance.need, "g")}
                {result.value.fragrance.missing > 0 ? (
                  <span className="text-mattone">
                    {" "}
                    · ne hai {formatAmount(result.value.fragrance.stock, "g")}, mancano{" "}
                    {formatAmount(result.value.fragrance.missing, "g")}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {" "}
                    · ne hai {formatAmount(result.value.fragrance.stock, "g")} ✓
                  </span>
                )}
              </li>
            ) : null}
            {result.value.items.map((i) => (
              <li key={i.item.id}>
                {i.item.name}: {formatAmount(i.need, i.item.unit)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p aria-live="polite" className={error ? ERROR_CLASS : "sr-only"}>
        {error ?? ""}
      </p>
      <Button
        className="self-start max-sm:h-11 max-sm:w-full"
        disabled={pending || result === null || !result.ok}
        onClick={add}
      >
        Aggiungi al piano
      </Button>
    </div>
  );
}
