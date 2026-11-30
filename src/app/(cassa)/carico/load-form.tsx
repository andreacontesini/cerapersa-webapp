"use client";

import { Minus, Plus, Printer } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PosProduct } from "@/lib/catalog";
import { clampLoad, loadSummary, type LoadConflict } from "@/lib/load";
import { cn } from "@/lib/utils";
import { saveLoad } from "./actions";

interface Props {
  products: PosProduct[];
  writableIds: number[] | null;
  eventName: string;
  eventDate: string;
}

const categoryOf = (p: PosProduct) => p.categories[0]?.name ?? "Altri prodotti";

export function LoadForm({ products, writableIds, eventName, eventDate }: Props) {
  const stocked = products.filter((p) => p.manageStock);
  const alwaysAvailable = products.filter((p) => !p.manageStock);
  const initial = useMemo(
    () => Object.fromEntries(stocked.map((p) => [p.id, p.eventStock ?? 0])),
    [stocked],
  );
  const [values, setValues] = useState<Record<number, number>>(initial);
  const [totals, setTotals] = useState<Record<number, number | null>>(() =>
    Object.fromEntries(stocked.map((p) => [p.id, p.stockTotal])),
  );
  const [showSoldOut, setShowSoldOut] = useState(false);
  const [conflicts, setConflicts] = useState<LoadConflict[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const canEdit = (id: number) => writableIds === null || writableIds.includes(id);
  const dirty = stocked.some((p) => values[p.id] !== initial[p.id]);
  const summary = loadSummary(values);

  const set = (id: number, v: number) =>
    setValues((prev) => ({ ...prev, [id]: clampLoad(v, totals[id] ?? 0) }));
  const setAll = (fn: (p: PosProduct) => number) =>
    setValues((prev) => {
      const next = { ...prev };
      for (const p of stocked) if (canEdit(p.id)) next[p.id] = clampLoad(fn(p), totals[p.id] ?? 0);
      return next;
    });

  const visible = stocked.filter(
    (p) => showSoldOut || (totals[p.id] ?? 0) > 0 || (values[p.id] ?? 0) > 0,
  );
  const hiddenCount = stocked.length - visible.length;
  const groups = Map.groupBy(visible, categoryOf);

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await saveLoad(
        stocked.map((p) => ({
          id: p.id,
          eventStock: values[p.id] ?? 0,
          expectedTotal: totals[p.id] ?? null,
        })),
      );
      if (res.conflicts?.length) {
        setConflicts(res.conflicts);
        setTotals((prev) => {
          const next = { ...prev };
          for (const c of res.conflicts!) next[c.id] = c.currentTotal;
          return next;
        });
        setValues((prev) => {
          const next = { ...prev };
          for (const c of res.conflicts!) next[c.id] = clampLoad(prev[c.id] ?? 0, c.currentTotal);
          return next;
        });
        return;
      }
      if (res.error) {
        setError(res.error);
        return;
      }
      setConflicts([]);
      toast.success(res.saved ? "Carico salvato" : "Nessuna modifica da salvare");
    });
  }

  const printList = stocked.filter((p) => (values[p.id] ?? 0) > 0);

  return (
    <>
      <div className="flex flex-col gap-6 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setAll((p) => totals[p.id] ?? 0)}>
            Porta tutto
          </Button>
          <Button variant="outline" onClick={() => setAll(() => 0)}>
            Azzera
          </Button>
          <Button variant="ghost" onClick={() => window.print()} disabled={printList.length === 0}>
            <Printer aria-hidden />
            Stampa lista
          </Button>
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-[15px]">
            <input
              type="checkbox"
              checked={showSoldOut}
              onChange={(e) => setShowSoldOut(e.target.checked)}
              className="size-4 accent-antracite"
            />
            Mostra anche gli esauriti{hiddenCount > 0 ? ` (${hiddenCount})` : ""}
          </label>
        </div>

        {conflicts.length > 0 ? (
          <div
            role="alert"
            className="rounded-xl border border-ambra/30 bg-ambra-chiara px-4 py-3 text-[15px]"
          >
            <p className="font-semibold">Nel frattempo è cambiata la giacenza di alcuni prodotti</p>
            <ul className="mt-1 list-inside list-disc">
              {conflicts.map((c) => (
                <li key={c.id}>
                  {c.name}: totale da {c.expectedTotal ?? 0} a {c.currentTotal ?? 0}
                </li>
              ))}
            </ul>
            <p className="mt-1">
              Probabilmente è arrivato un ordine online. Controlla e salva di nuovo.
            </p>
          </div>
        ) : null}

        {[...groups].map(([category, items]) => (
          <section key={category} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{category}</h2>
            <div className="overflow-hidden rounded-2xl border border-linea bg-card">
              <div className="hidden grid-cols-[1fr_5rem_5rem_15rem] gap-4 border-b border-linea px-4 py-2 text-sm text-muted-foreground sm:grid">
                <span>Prodotto</span>
                <span className="text-right">Totale</span>
                <span className="text-right">A casa</span>
                <span className="text-right">Al banco</span>
              </div>
              <ul className="divide-y divide-linea">
                {items.map((p) => {
                  const total = totals[p.id] ?? 0;
                  const v = values[p.id] ?? 0;
                  const editable = canEdit(p.id);
                  const changed = v !== initial[p.id];
                  return (
                    <li
                      key={p.id}
                      className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_5rem_5rem_15rem]"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className={cn("font-medium", total === 0 && "text-muted-foreground")}>
                          {p.name}
                        </span>
                        {!editable ? (
                          <span className="text-sm text-muted-foreground">
                            Sola lettura in modalità test
                          </span>
                        ) : changed ? (
                          <span className="text-sm text-salvia-scura">Modificato</span>
                        ) : null}
                      </span>
                      <span className="hidden text-right sm:block">{total}</span>
                      <span className="hidden text-right sm:block">{Math.max(0, total - v)}</span>
                      <span className="col-span-2 flex items-center justify-end gap-2 sm:col-span-1">
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Un pezzo in meno di ${p.name}`}
                          disabled={!editable || v <= 0}
                          onClick={() => set(p.id, v - 1)}
                        >
                          <Minus aria-hidden />
                        </Button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={total}
                          value={v}
                          disabled={!editable || total === 0}
                          aria-label={`Pezzi di ${p.name} al banco`}
                          onChange={(e) => set(p.id, Number(e.target.value))}
                          onFocus={(e) => e.target.select()}
                          className="h-11 w-16 [appearance:textfield] rounded-lg border border-input bg-white text-center text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:bg-muted disabled:text-muted-foreground [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Un pezzo in più di ${p.name}`}
                          disabled={!editable || v >= total}
                          onClick={() => set(p.id, v + 1)}
                        >
                          <Plus aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!editable || total === 0 || v === total}
                          onClick={() => set(p.id, total)}
                        >
                          Tutti
                        </Button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        ))}

        {alwaysAvailable.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            Sempre disponibili in cassa, senza giacenza da caricare:{" "}
            {alwaysAvailable.map((p) => p.name).join(", ")}.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-xl bg-mattone-chiaro px-4 py-3 text-mattone">
            {error}
          </p>
        ) : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-linea bg-crema/95 backdrop-blur-sm print:hidden">
        <div className="flex items-center gap-4 px-4 py-3 sm:px-6">
          <p className="text-[15px]">
            <span className="font-semibold">{summary.pieces} pezzi al banco</span>
            <span className="text-muted-foreground">
              {" "}
              in {summary.products} {summary.products === 1 ? "prodotto" : "prodotti"}
            </span>
            {dirty ? <span className="ml-3 text-ambra">Modifiche non salvate</span> : null}
          </p>
          <div className="ml-auto flex gap-2">
            {dirty ? (
              <Button
                variant="ghost"
                size="lg"
                onClick={() => setValues(initial)}
                disabled={pending}
              >
                Annulla modifiche
              </Button>
            ) : null}
            <Button size="lg" onClick={save} disabled={pending || !dirty}>
              {pending ? "Salvataggio su WooCommerce…" : "Salva carico"}
            </Button>
          </div>
        </div>
      </div>

      {/* Lista da stampare: cosa mettere negli scatoloni */}
      <div className="hidden print:block">
        <h1 className="text-xl font-semibold">Lista di carico: {eventName}</h1>
        <p className="mb-4 first-letter:uppercase">{eventDate}</p>
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b text-left">
              <th className="w-8 py-1"></th>
              <th className="py-1">Prodotto</th>
              <th className="py-1">Categoria</th>
              <th className="py-1 text-right">Pezzi</th>
            </tr>
          </thead>
          <tbody>
            {printList.map((p) => (
              <tr key={p.id} className="border-b">
                <td className="py-1.5">☐</td>
                <td className="py-1.5">{p.name}</td>
                <td className="py-1.5">{categoryOf(p)}</td>
                <td className="py-1.5 text-right font-semibold">{values[p.id]}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td></td>
              <td className="pt-2 font-semibold" colSpan={2}>
                Totale
              </td>
              <td className="pt-2 text-right font-semibold">{summary.pieces}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
