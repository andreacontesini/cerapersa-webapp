"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import type { LineCategory } from "@/lib/cart";
import { CUSTOM_NAME_MAX } from "@/lib/direct-sales";
import { parseEuroInput } from "@/lib/money";
import { useCart } from "@/stores/cart";

/** Per le statistiche: senza scelta il prodotto finirebbe in "Altro" */
const CATEGORY_OPTIONS: { value: LineCategory; label: string }[] = [
  { value: "candele", label: "Candela" },
  { value: "spray", label: "Spray" },
  { value: "altro", label: "Altro" },
];

/**
 * Vendita diretta: un prodotto che non è in magazzino né sul sito (es. appena fatto).
 * Titolo e prezzo liberi, nessuna giacenza da scalare.
 */
export function CustomProduct() {
  const addCustom = useCart((s) => s.addCustom);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState<LineCategory | null>(null);
  const [touched, setTouched] = useState(false);

  const cents = parseEuroInput(price);
  const nameError = !name.trim() ? "Scrivi il nome del prodotto." : null;
  const priceError =
    cents === null || cents <= 0 ? "Scrivi un prezzo valido, per esempio 12,50." : null;
  const categoryError = category ? null : "Scegli se è una candela, uno spray o altro.";

  if (!open) {
    return (
      <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        Prodotto personalizzato
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-dashed border-linea bg-card p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (nameError || priceError || categoryError) return;
        addCustom({ name: name.trim(), priceCents: cents!, category: category! });
        setName("");
        setPrice("");
        setCategory(null);
        setTouched(false);
        setOpen(false);
      }}
    >
      <div>
        <p className="font-medium">Prodotto personalizzato</p>
        <p className="text-xs text-muted-foreground">
          Per un prodotto che non è in magazzino: nessuna giacenza viene scalata.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium">
          Nome
          <Input
            value={name}
            maxLength={CUSTOM_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            placeholder="Es. Candela lavanda 200 g"
            aria-invalid={touched && nameError ? true : undefined}
            autoFocus
          />
          {touched && nameError ? <span className="text-mattone">{nameError}</span> : null}
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium sm:w-32">
          Prezzo (€)
          <Input
            value={price}
            inputMode="decimal"
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0,00"
            aria-invalid={touched && priceError ? true : undefined}
          />
          {touched && priceError ? <span className="text-mattone">{priceError}</span> : null}
        </label>
      </div>
      <div className="flex flex-col gap-1 text-xs font-medium">
        <span>Tipo (per le statistiche)</span>
        <Segmented
          label="Tipo di prodotto"
          value={category}
          options={CATEGORY_OPTIONS}
          onChange={setCategory}
          className="sm:max-w-sm"
        />
        {touched && categoryError ? <span className="text-mattone">{categoryError}</span> : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit">Aggiungi al carrello</Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setTouched(false);
          }}
        >
          Annulla
        </Button>
      </div>
    </form>
  );
}
