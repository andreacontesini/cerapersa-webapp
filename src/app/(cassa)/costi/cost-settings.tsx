"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { forfettarioShare, qtyToInput, type CostSettings, type Regime } from "@/lib/costs";
import { saveCostSettingsAction } from "./actions";

const pct = (n: number) => `${(Math.round(n * 10) / 10).toString().replace(".", ",")}%`;

/** Parametri per tasse stimate e avvisi. */
export function CostSettingsForm({ settings }: { settings: CostSettings }) {
  const [regime, setRegime] = useState<Regime>(settings.regime);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const fields = [
    { name: "coefficient", label: "Coefficiente di redditività", value: settings.coefficient_pct },
    { name: "tax", label: "Imposta sostitutiva", value: settings.tax_pct },
    {
      name: "contributions",
      label: "Contributi INPS sul reddito",
      value: settings.contributions_pct,
    },
    { name: "minMargin", label: "Margine minimo per gli avvisi", value: settings.min_margin_pct },
  ];

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        start(async () => {
          const data = Object.fromEntries(
            [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
          );
          const r = await saveCostSettingsAction({ ...data, regime });
          if (!r.ok) {
            setError(r.error);
            return;
          }
          setError(null);
          toast.success("Impostazioni salvate");
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-foreground/90">
          Avvisi e prezzi consigliati su
        </span>
        <Segmented
          label="Regime per gli avvisi"
          value={regime}
          onChange={setRegime}
          options={[
            { value: "privato", label: "Oggi (senza P.IVA)" },
            { value: "forfettario", label: "Forfettario" },
          ]}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {fields.map((f) => (
          <div key={f.name} className="flex flex-col gap-1.5">
            <Label htmlFor={`settings-${f.name}`} className="leading-tight">
              {f.label}
            </Label>
            <div className="relative">
              <Input
                id={`settings-${f.name}`}
                name={f.name}
                inputMode="decimal"
                defaultValue={qtyToInput(f.value)}
                className="pr-8 text-right"
                required
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
                %
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        In forfettario vanno in tasse circa il {pct(forfettarioShare(settings) * 100)} del prezzo:
        reddito = prezzo × coefficiente, contributi sul reddito, imposta sul resto. Niente IVA: i
        costi restano IVA inclusa. Coefficiente 67% per produzione artigianale (40% commercio, 54%
        ambulante non alimentare); imposta 5% solo nei primi 5 anni della P.IVA. Il minimo fisso
        INPS di artigiani e commercianti non dipende dai pezzi e non è compreso: da verificare col
        commercialista.
      </p>
      {error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        className="self-start max-sm:h-11 max-sm:self-stretch"
        disabled={pending}
      >
        {pending ? "Salvataggio…" : "Salva impostazioni"}
      </Button>
    </form>
  );
}
