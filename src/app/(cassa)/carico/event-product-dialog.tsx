"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { retryWhileBusy } from "@/components/busy-retry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PosProduct } from "@/lib/catalog";
import { centsToInput } from "@/lib/money";
import { createEventProduct, editEventProduct, removeEventProduct } from "./actions";

const NEW_CATEGORY = "__nuova__";

export type EventProductEditor =
  { mode: "new"; category: string | null } | { mode: "edit"; product: PosProduct };

/**
 * Prodotto solo per l'evento: non è su WooCommerce, vale solo per l'evento attivo.
 * Si salva subito (non con "Salva carico"); poi la pagina si ricarica con il prodotto.
 */
export function EventProductDialog({
  editor,
  categories,
  unlocked,
  onClose,
}: {
  editor: EventProductEditor;
  /** Categorie già presenti in cassa */
  categories: string[];
  unlocked: boolean;
  onClose: () => void;
}) {
  const editing = editor.mode === "edit" ? editor.product : null;
  const initialCategory =
    editor.mode === "edit" ? (editor.product.categories[0]?.name ?? "") : (editor.category ?? "");
  const [choice, setChoice] = useState(
    categories.includes(initialCategory) ? initialCategory : categories.length ? "" : NEW_CATEGORY,
  );
  const [newCategory, setNewCategory] = useState(
    categories.includes(initialCategory) ? "" : initialCategory,
  );
  const [name, setName] = useState(editing?.name ?? "");
  const [price, setPrice] = useState(editing ? centsToInput(editing.priceCents) : "");
  const [qty, setQty] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  const category = choice === NEW_CATEGORY ? newCategory : choice;

  function run(action: () => ReturnType<typeof createEventProduct>, done: string) {
    setError(null);
    startTransition(async () => {
      const res = await retryWhileBusy(action);
      if (res.error) {
        setError(res.error);
        return;
      }
      toast.success(done);
      onClose();
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (editing) {
      run(
        () => editEventProduct(editing.id, { category, name, price }, { unlocked }),
        "Prodotto aggiornato",
      );
    } else {
      run(
        () => createEventProduct({ category, name, price, qty }, { unlocked }),
        "Prodotto aggiunto al carico",
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-antracite/40 p-4 backdrop-blur-[2px] print:hidden"
    >
      <form
        onSubmit={submit}
        className="flex w-full max-w-md flex-col gap-4 rounded-lg border border-linea bg-card p-6 shadow-[0_12px_40px_rgb(59_55_56/0.18)]"
      >
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-lg font-semibold">
            {editing ? "Modifica prodotto" : "Aggiungi un prodotto"}
          </h2>
          <p className="text-sm text-muted-foreground">
            Solo per questo evento: non viene creato su WooCommerce.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ep-category">Categoria</Label>
          <select
            id="ep-category"
            value={choice}
            onChange={(e) => {
              setChoice(e.target.value);
              if (e.target.value !== NEW_CATEGORY) setNewCategory("");
            }}
            className="h-10 w-full rounded-md border border-input bg-white px-2 text-[16px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:h-9 md:text-base"
          >
            {choice === "" ? (
              <option value="" disabled>
                Scegli…
              </option>
            ) : null}
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value={NEW_CATEGORY}>Nuova categoria…</option>
          </select>
          {choice === NEW_CATEGORY ? (
            <Input
              aria-label="Nome della nuova categoria"
              placeholder="Nome della nuova categoria"
              value={newCategory}
              maxLength={40}
              onChange={(e) => setNewCategory(e.target.value)}
              autoFocus={categories.length > 0}
            />
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ep-name">Nome del prodotto</Label>
          <Input
            id="ep-name"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            autoFocus={choice !== NEW_CATEGORY}
            autoComplete="off"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ep-price">Prezzo (€)</Label>
            <Input
              id="ep-price"
              inputMode="decimal"
              placeholder="12,50"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              autoComplete="off"
            />
          </div>
          {editing ? (
            <p className="self-end pb-2 text-xs text-muted-foreground">
              I pezzi al banco si cambiano dall&apos;elenco del carico.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ep-qty">Pezzi al banco</Label>
              <Input
                id="ep-qty"
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                onFocus={(e) => e.target.select()}
                autoComplete="off"
              />
            </div>
          )}
        </div>

        {/* Spazio dell'errore sempre riservato: la finestra non cambia altezza */}
        <p role="alert" className="min-h-10 text-sm text-mattone">
          {error}
        </p>

        {confirmDelete && editing ? (
          <div className="flex flex-col gap-3 rounded-md bg-mattone-chiaro p-3 text-sm">
            <p>Eliminare {editing.name}? Sparisce dal carico e dalla cassa.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="max-sm:h-11"
                disabled={pending}
                onClick={() => setConfirmDelete(false)}
              >
                No, tienilo
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="max-sm:h-11"
                disabled={pending}
                onClick={() =>
                  run(() => removeEventProduct(editing.id, { unlocked }), "Prodotto eliminato")
                }
              >
                Sì, elimina
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            {editing ? (
              <Button
                type="button"
                variant="ghost"
                className="text-mattone max-sm:h-11 sm:mr-auto"
                disabled={pending}
                onClick={() => setConfirmDelete(true)}
              >
                Elimina
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="max-sm:h-11 sm:ml-auto"
              disabled={pending}
              onClick={onClose}
            >
              Annulla
            </Button>
            <Button type="submit" className="min-w-28 max-sm:h-11" disabled={pending}>
              {pending ? "Salvataggio…" : editing ? "Salva" : "Aggiungi"}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
