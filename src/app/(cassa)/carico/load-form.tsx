"use client";

import { retryWhileBusy } from "@/components/busy-retry";
import { Lock, LockOpen, Minus, Pencil, Plus, Printer } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PosProduct } from "@/lib/catalog";
import { categoryChoices } from "@/lib/event-products";
import { formatEuro } from "@/lib/money";
import { clampLoad, loadSummary, MAX_UNMANAGED_LOAD, type LoadConflict } from "@/lib/load";
import { cn } from "@/lib/utils";
import { saveLoad } from "./actions";
import { EventProductDialog, type EventProductEditor } from "./event-product-dialog";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

interface Props {
  products: PosProduct[];
  writableIds: number[] | null;
  eventName: string;
  eventDate: string;
  /** Vendite valide dell'evento: dalla prima vendita il carico è bloccato */
  salesCount: number;
  /** Pezzi in prenotazioni aperte per prodotto: già tolti dal totale WooCommerce */
  reserved?: Record<number, number>;
}

type Values = Record<number, number | null>;

const categoryOf = (p: PosProduct) => p.categories[0]?.name ?? "Altri prodotti";

export function LoadForm({
  products,
  writableIds,
  eventName,
  eventDate,
  salesCount,
  reserved = {},
}: Props) {
  // Il componente viene ricreato (key) a ogni salvataggio: i valori iniziali restano stabili
  const [initial] = useState<Values>(() =>
    Object.fromEntries(
      products.map((p) => [p.id, p.manageStock ? (p.eventStock ?? 0) : p.eventStock]),
    ),
  );
  const [values, setValues] = useState<Values>(initial);
  const [totals, setTotals] = useState<Record<number, number | null>>(() =>
    Object.fromEntries(products.map((p) => [p.id, p.stockTotal])),
  );
  const [showSoldOut, setShowSoldOut] = useState(false);
  const [conflicts, setConflicts] = useState<LoadConflict[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Dalla prima vendita il carico si blocca: i pezzi al banco scendono da soli con le vendite.
  // Si sblocca con conferma; il modulo viene ricreato a ogni salvataggio e a ogni nuova vendita,
  // quindi poi torna bloccato da solo.
  const [unlocked, setUnlocked] = useState(false);
  const [confirmingUnlock, setConfirmingUnlock] = useState(false);
  const locked = salesCount > 0 && !unlocked;
  // Prodotto solo per l'evento: aggiunta o modifica nella finestra sovrapposta
  const [editor, setEditor] = useState<EventProductEditor | null>(null);
  const categories = useMemo(() => categoryChoices(products), [products]);

  const canEdit = (id: number) => !locked && (writableIds === null || writableIds.includes(id));
  const dirty = products.some((p) => values[p.id] !== initial[p.id]);
  const summary = loadSummary(values);
  // I prodotti dell'evento si salvano subito e la pagina riparte dai dati salvati:
  // con pezzi modificati e non salvati si salva prima il carico
  const canAddProducts = !locked && !dirty && !pending;
  const addTitle = locked
    ? "Sblocca il carico per aggiungere prodotti"
    : dirty
      ? "Salva prima le modifiche al carico"
      : undefined;

  const set = (p: PosProduct, v: number | null) =>
    setValues((prev) => ({
      ...prev,
      [p.id]: v === null ? null : clampLoad(v, totals[p.id] ?? 0, p.manageStock),
    }));

  /** "Porta tutto" e "Azzera" valgono per i prodotti con un totale su WooCommerce. */
  const setAllManaged = (fn: (p: PosProduct) => number) =>
    setValues((prev) => {
      const next = { ...prev };
      for (const p of products) {
        if (p.manageStock && canEdit(p.id)) next[p.id] = clampLoad(fn(p), totals[p.id] ?? 0);
      }
      return next;
    });

  const visible = products.filter(
    (p) => !p.manageStock || showSoldOut || (totals[p.id] ?? 0) > 0 || (values[p.id] ?? 0) > 0,
  );
  const hiddenCount = products.length - visible.length;
  const groups = Map.groupBy(visible, categoryOf);

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await retryWhileBusy(() =>
        withProgress("Salvataggio carico", EXPECTED_MS.load, () =>
          saveLoad(
            products.map((p) => ({
              id: p.id,
              eventStock: values[p.id] ?? (p.manageStock ? 0 : null),
              expectedTotal: totals[p.id] ?? null,
            })),
            { unlocked },
          ),
        ),
      );
      if (res.conflicts?.length) {
        const changed = res.conflicts;
        setConflicts(changed);
        setTotals((prev) => {
          const next = { ...prev };
          for (const c of changed) next[c.id] = c.currentTotal;
          return next;
        });
        setValues((prev) => {
          const next = { ...prev };
          for (const c of changed) next[c.id] = clampLoad(prev[c.id] ?? 0, c.currentTotal);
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

  const printList = products.filter((p) => (values[p.id] ?? 0) > 0);

  return (
    <>
      <div className="flex flex-col gap-6 print:hidden">
        {salesCount > 0 ? (
          <LockNotice
            salesCount={salesCount}
            unlocked={unlocked}
            confirming={confirmingUnlock}
            onAsk={() => setConfirmingUnlock(true)}
            onCancel={() => setConfirmingUnlock(false)}
            onConfirm={() => {
              setUnlocked(true);
              setConfirmingUnlock(false);
            }}
            onRelock={() => {
              setValues(initial);
              setUnlocked(false);
            }}
          />
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={locked}
            onClick={() => setAllManaged((p) => totals[p.id] ?? 0)}
          >
            Porta tutto
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={locked}
            onClick={() => setAllManaged(() => 0)}
          >
            Azzera
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canAddProducts}
            title={addTitle}
            onClick={() => setEditor({ mode: "new", category: null })}
          >
            <Plus aria-hidden />
            Prodotto per l&apos;evento
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.print()}
            disabled={printList.length === 0}
          >
            <Printer aria-hidden />
            Stampa lista
          </Button>
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={showSoldOut}
              onChange={(e) => setShowSoldOut(e.target.checked)}
              className="size-3.5 accent-antracite"
            />
            Mostra anche gli esauriti{hiddenCount > 0 ? ` (${hiddenCount})` : ""}
          </label>
        </div>

        {conflicts.length > 0 ? (
          <div
            role="alert"
            className="rounded-md border border-ambra/30 bg-ambra-chiara px-4 py-3 text-base"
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
          <section key={category} className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-muted-foreground">{category}</h2>
            <div className="overflow-hidden rounded-lg border border-linea bg-card">
              <div className="hidden grid-cols-[1fr_5rem_5rem_13rem] gap-4 border-b border-linea px-4 py-2 text-xs text-muted-foreground sm:grid">
                <span>Prodotto</span>
                <span className="text-right">Totale</span>
                <span className="text-right">A casa</span>
                <span className="text-right">Al banco</span>
              </div>
              <ul className="divide-y divide-linea">
                {items.map((p) => (
                  <LoadRow
                    key={p.id}
                    product={p}
                    total={totals[p.id] ?? null}
                    reserved={reserved[p.id] ?? 0}
                    value={values[p.id] ?? null}
                    changed={values[p.id] !== initial[p.id]}
                    editable={canEdit(p.id)}
                    onChange={(v) => set(p, v)}
                    onEdit={
                      p.eventOnly && canAddProducts
                        ? () => setEditor({ mode: "edit", product: p })
                        : undefined
                    }
                    editTitle={addTitle}
                  />
                ))}
              </ul>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="self-start max-sm:h-10"
              disabled={!canAddProducts}
              title={addTitle}
              onClick={() => setEditor({ mode: "new", category })}
            >
              <Plus aria-hidden />
              Aggiungi prodotto in {category}
            </Button>
          </section>
        ))}

        {error ? (
          <p role="alert" className="rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
            {error}
          </p>
        ) : null}
      </div>

      {/* Appiccicata in fondo allo schermo mentre si scorre l'elenco (sul telefono sopra la
          barra delle sezioni, sul Mac come pannello); finito l'elenco si ferma, senza coprire
          il footer */}
      <div className="sticky bottom-(--mobile-nav-h) z-20 -mx-4 border-t border-linea bg-crema/95 backdrop-blur-sm sm:bottom-3 sm:mx-0 sm:rounded-lg sm:border sm:shadow-[0_6px_20px_rgb(59_55_56/0.12)] print:hidden">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <p className="text-sm">
            <span className="font-semibold">{summary.pieces} pezzi al banco</span>
            <span className="text-muted-foreground">
              {" "}
              in {summary.products} {summary.products === 1 ? "prodotto" : "prodotti"}
            </span>
            {/* Testo e "Annulla modifiche" sempre al loro posto (invisibili senza modifiche):
                la barra non cambia forma mentre si caricano i pezzi */}
            <span className={cn("ml-3 text-ambra", !dirty && "invisible")} aria-hidden={!dirty}>
              Modifiche non salvate
            </span>
          </p>
          <div className="ml-auto flex gap-2">
            <Button
              variant="ghost"
              size="default"
              className={cn(!dirty && "invisible")}
              tabIndex={dirty ? undefined : -1}
              aria-hidden={dirty ? undefined : true}
              onClick={() => setValues(initial)}
              disabled={pending || !dirty}
            >
              Annulla modifiche
            </Button>
            <Button className="min-w-32" onClick={save} disabled={pending || !dirty}>
              {pending ? "Salvataggio…" : "Salva carico"}
            </Button>
          </div>
        </div>
      </div>

      {editor ? (
        <EventProductDialog
          editor={editor}
          categories={categories}
          unlocked={unlocked}
          onClose={() => setEditor(null)}
        />
      ) : null}

      {/* Lista da stampare: cosa mettere negli scatoloni */}
      <div className="hidden print:block">
        <h1 className="text-xl font-semibold">Lista di carico: {eventName}</h1>
        <p className="mb-4 first-letter:uppercase">{eventDate}</p>
        <table className="w-full border-collapse text-sm">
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

function LoadRow({
  product: p,
  total,
  reserved,
  value,
  changed,
  editable,
  onChange,
  onEdit,
  editTitle,
}: {
  product: PosProduct;
  total: number | null;
  /** Pezzi prenotati: non sono nel totale (la prenotazione li ha già tolti) */
  reserved: number;
  value: number | null;
  changed: boolean;
  editable: boolean;
  onChange: (v: number | null) => void;
  /** Solo prodotti dell'evento: apre la modifica (assente = non modificabile adesso) */
  onEdit?: () => void;
  editTitle?: string;
}) {
  const managed = p.manageStock;
  const eventOnly = p.eventOnly === true;
  const max = managed ? Math.max(0, total ?? 0) : MAX_UNMANAGED_LOAD;
  const v = value ?? 0;
  const note = !editable
    ? "Sola lettura in modalità test"
    : eventOnly
      ? `Solo per questo evento · ${formatEuro(p.priceCents)}`
      : !managed && value === null
        ? "Non contato: in cassa sempre vendibile"
        : !managed
          ? "Giacenza non gestita su WooCommerce"
          : null;

  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-4 py-2.5 max-sm:py-3 sm:grid-cols-[1fr_5rem_5rem_13rem]">
      <span className="flex min-w-0 flex-col">
        <span className={cn("font-medium", managed && max === 0 && "text-muted-foreground")}>
          {p.name}
          {/* "modificato" sulla stessa riga del nome: la riga non cambia altezza */}
          {changed && editable && managed ? (
            <span className="ml-2 rounded-sm bg-salvia-chiara px-1.5 py-px align-middle text-xs font-normal text-salvia-scura">
              modificato
            </span>
          ) : null}
        </span>
        {note ? (
          <span
            className={cn(
              "text-xs",
              changed && editable ? "text-salvia-scura" : "text-muted-foreground",
            )}
          >
            {changed && editable && !managed ? "Modificato" : note}
          </span>
        ) : null}
        {reserved > 0 ? (
          <span className="text-xs text-ambra">
            {reserved} {reserved === 1 ? "prenotato" : "prenotati"} · già{" "}
            {reserved === 1 ? "tolto" : "tolti"} dal totale
          </span>
        ) : null}
        {/* Telefono: le colonne Totale e A casa non ci stanno, i numeri vanno qui */}
        {managed ? (
          <span className="text-xs text-muted-foreground tabular-nums sm:hidden">
            Totale {total ?? 0} · a casa {Math.max(0, (total ?? 0) - v)}
          </span>
        ) : null}
      </span>
      <span className="hidden text-right sm:block">{managed ? (total ?? 0) : "—"}</span>
      <span className="hidden text-right sm:block">
        {managed ? Math.max(0, (total ?? 0) - v) : "—"}
      </span>
      <span className="col-span-2 flex items-center justify-end gap-2 sm:col-span-1">
        <Button
          variant="outline"
          size="icon-sm"
          className="max-md:size-10"
          aria-label={`Un pezzo in meno di ${p.name}`}
          disabled={!editable || v <= 0}
          onClick={() => onChange(v - 1)}
        >
          <Minus aria-hidden />
        </Button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={max}
          value={value ?? ""}
          placeholder={managed ? "0" : "—"}
          disabled={!editable || (managed && max === 0)}
          aria-label={`Pezzi di ${p.name} al banco`}
          onChange={(e) =>
            onChange(
              e.target.value === "" ? (managed || eventOnly ? 0 : null) : Number(e.target.value),
            )
          }
          onFocus={(e) => e.target.select()}
          className="h-8 w-12 [appearance:textfield] rounded-lg border border-input bg-white text-center text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:bg-muted disabled:text-muted-foreground max-md:h-10 max-md:w-14 [&::-webkit-inner-spin-button]:appearance-none"
        />
        <Button
          variant="outline"
          size="icon-sm"
          className="max-md:size-10"
          aria-label={`Un pezzo in più di ${p.name}`}
          disabled={!editable || v >= max}
          onClick={() => onChange(v + 1)}
        >
          <Plus aria-hidden />
        </Button>
        {managed ? (
          <Button
            variant="ghost"
            size="xs"
            className="w-14 text-muted-foreground max-md:h-10"
            disabled={!editable || max === 0 || v === max}
            onClick={() => onChange(max)}
          >
            Tutti
          </Button>
        ) : eventOnly ? (
          <Button
            variant="ghost"
            size="xs"
            className="w-14 text-muted-foreground max-md:h-10"
            disabled={!onEdit}
            title={editTitle}
            aria-label={`Modifica ${p.name}`}
            onClick={onEdit}
          >
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="xs"
            className="w-14 text-muted-foreground max-md:h-10"
            disabled={!editable || value === null}
            onClick={() => onChange(null)}
            title="Non contare: in cassa resta sempre vendibile"
          >
            Svuota
          </Button>
        )}
      </span>
    </li>
  );
}

/** Avviso del carico bloccato (dalla prima vendita), con sblocco confermato. */
function LockNotice({
  salesCount,
  unlocked,
  confirming,
  onAsk,
  onCancel,
  onConfirm,
  onRelock,
}: {
  salesCount: number;
  unlocked: boolean;
  confirming: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  onRelock: () => void;
}) {
  const sales = `${salesCount} ${salesCount === 1 ? "vendita" : "vendite"}`;
  if (unlocked) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-ambra/40 bg-ambra-chiara px-4 py-3">
        <LockOpen aria-hidden className="size-4 shrink-0 text-ambra" />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">Carico sbloccato.</span>{" "}
          <span className="text-muted-foreground">
            Modifica e salva: dopo il salvataggio si blocca di nuovo.
          </span>
        </p>
        <Button variant="ghost" size="sm" onClick={onRelock}>
          Blocca senza salvare
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-linea bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Lock aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">Carico bloccato: ci sono già {sales}.</span>{" "}
          <span className="text-muted-foreground">
            Ora i pezzi al banco scendono da soli con le vendite.
          </span>
        </p>
        {confirming ? null : (
          <Button variant="outline" size="sm" className="max-sm:h-10" onClick={onAsk}>
            Sblocca carico
          </Button>
        )}
      </div>
      {confirming ? (
        <div
          role="alertdialog"
          aria-label="Conferma sblocco del carico"
          className="flex flex-col gap-3 rounded-md bg-ambra-chiara p-3 text-sm"
        >
          <p>
            Sbloccare il carico? Le modifiche cambiano i pezzi al banco durante l&apos;evento, anche
            quelli già scesi con le {sales}. Fallo solo per correggere un errore o se porti altri
            pezzi al banco.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="max-sm:h-11" onClick={onCancel}>
              No, lascia bloccato
            </Button>
            <Button className="max-sm:h-11" onClick={onConfirm}>
              Sì, sblocca
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
