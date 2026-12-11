"use client";

import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { qtyToInput } from "@/lib/costs";
import { FRAGRANCE_USES, USE_LABELS, type Fragrance, type FragranceUse } from "@/lib/fragrances";
import { cn } from "@/lib/utils";
import { deleteFragranceAction, saveFragranceAction, setFragranceStockAction } from "./actions";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";
type Filter = "tutte" | "candele" | "spray";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "tutte", label: "Tutte" },
  { key: "candele", label: "Candele" },
  { key: "spray", label: "Spray" },
];
const matchesFilter = (uses: FragranceUse, f: Filter) =>
  f === "tutte" || uses === "entrambi" || uses === f;

/** Archivio: ricerca, filtro per uso, giacenza che si salva da sola, modulo nella riga. */
export function FragranceList({ fragrances }: { fragrances: Fragrance[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("tutte");
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const q = query.trim().toLowerCase();
  const visible = fragrances.filter(
    (f) =>
      matchesFilter(f.uses, filter) &&
      (q === "" ||
        f.name.toLowerCase().includes(q) ||
        (f.original_name ?? "").toLowerCase().includes(q)),
  );
  const close = () => setEditing(null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          type="search"
          aria-label="Cerca una fragranza"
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
      <ul className="rounded-lg border border-linea bg-card">
        {visible.map((f) => (
          <li key={f.id} className="border-t border-linea px-4 py-3 first:border-t-0">
            {editing === f.id ? (
              <FragranceForm fragrance={f} onDone={close} />
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{f.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {[f.original_name, USE_LABELS[f.uses], f.supplier].filter(Boolean).join(" · ")}
                    {f.url ? (
                      <>
                        {" · "}
                        <a
                          href={f.url}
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
                  {f.note ? <span className="text-xs text-muted-foreground">{f.note}</span> : null}
                </div>
                <div className="flex items-start justify-between gap-3">
                  <StockInput fragrance={f} />
                  <Button
                    variant="outline"
                    size="sm"
                    className="max-sm:h-10"
                    onClick={() => setEditing(f.id)}
                  >
                    Modifica
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
        {visible.length === 0 ? (
          <li className="px-4 py-3 text-sm text-muted-foreground">
            {fragrances.length === 0
              ? "Nessuna fragranza: aggiungila qui sotto."
              : "Nessuna fragranza trovata."}
          </li>
        ) : null}
      </ul>
      {editing === "new" ? (
        <div className="rounded-lg border border-linea bg-card p-4">
          <FragranceForm fragrance={null} onDone={close} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11 max-sm:w-full"
          onClick={() => setEditing("new")}
        >
          Nuova fragranza
        </Button>
      )}
    </div>
  );
}

/** Grammi in casa: si salvano uscendo dal campo o con Invio, solo se cambiati. */
function StockInput({ fragrance }: { fragrance: Fragrance }) {
  const shown = qtyToInput(fragrance.stock_g);
  const [value, setValue] = useState(shown);
  const [synced, setSynced] = useState(shown);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [pending, start] = useTransition();
  if (synced !== shown) {
    setSynced(shown);
    setValue(shown);
  }
  const save = () => {
    if (value.trim() === shown) return;
    start(async () => {
      const r = await setFragranceStockAction(fragrance.id, value);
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
          aria-label={`Grammi di ${fragrance.name} in casa`}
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
            fragrance.stock_g <= 0 && "text-muted-foreground",
          )}
        />
        <span className="text-sm text-muted-foreground">g</span>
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

function FragranceForm({
  fragrance: f,
  onDone,
}: {
  fragrance: Fragrance | null;
  onDone: () => void;
}) {
  const key = f?.id ?? "new";
  const field = (id: string) => `fragranza-${key}-${id}`;
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const submit = (form: HTMLFormElement) =>
    start(async () => {
      const data = Object.fromEntries(
        [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
      );
      const r = await saveFragranceAction(f?.id ?? null, data);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(f ? "Fragranza aggiornata" : "Fragranza aggiunta");
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!f) return;
      const r = await deleteFragranceAction(f.id);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success("Fragranza eliminata");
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
          <Label htmlFor={field("name")}>Come la chiami (nome in cassa)</Label>
          <Input id={field("name")} name="name" defaultValue={f?.name} maxLength={80} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("originalName")}>
            Nome originale <span className="font-normal text-muted-foreground">(facoltativo)</span>
          </Label>
          <Input
            id={field("originalName")}
            name="originalName"
            defaultValue={f?.original_name ?? ""}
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
            defaultValue={f?.supplier ?? ""}
            maxLength={80}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("uses")}>Uso</Label>
          <select
            id={field("uses")}
            name="uses"
            className={SELECT_CLASS}
            defaultValue={f?.uses ?? "entrambi"}
          >
            {FRAGRANCE_USES.map((u) => (
              <option key={u} value={u}>
                {USE_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("url")}>
          Link al prodotto <span className="font-normal text-muted-foreground">(facoltativo)</span>
        </Label>
        <Input
          id={field("url")}
          name="url"
          type="url"
          defaultValue={f?.url ?? ""}
          maxLength={500}
          placeholder="https://"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("note")}>
          Note <span className="font-normal text-muted-foreground">(facoltative)</span>
        </Label>
        <textarea
          id={field("note")}
          name="note"
          className={TEXTAREA_CLASS}
          defaultValue={f?.note ?? ""}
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
        {f ? (
          confirmDelete ? (
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
              Conferma eliminazione
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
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
