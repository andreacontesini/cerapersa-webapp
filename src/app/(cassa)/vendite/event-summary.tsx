"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EXPENSE_SUGGESTIONS,
  FUEL_CENTS_PER_KM,
  FUEL_LABEL,
  fuelCostCents,
  fuelExpenseLabel,
  parseKm,
  type ExpenseRow,
} from "@/lib/expenses-repo";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { addExpenseAction, removeExpenseAction } from "./actions";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

interface Balance {
  salesCount: number;
  cancelledCount: number;
  discounts: number;
  average: number;
  cash: number;
  sumup: number;
  income: number;
  spent: number;
  net: number;
}

function Row({
  label,
  value,
  muted,
  strong,
  children,
  actionColumn = false,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  muted?: boolean;
  strong?: boolean;
  /** Azione della riga (es. cestino), in fondo dopo l'importo */
  children?: React.ReactNode;
  /** La tabella ha la colonna delle azioni: la riga la riserva anche se vuota */
  actionColumn?: boolean;
}) {
  return (
    <tr className="border-b border-linea last:border-0">
      <th
        scope="row"
        className={cn(
          "py-2 pr-3 text-left font-normal",
          muted && "text-muted-foreground",
          strong && "font-semibold",
        )}
      >
        {label}
      </th>
      <td className={cn("py-2 text-right tabular-nums", strong && "font-semibold")}>{value}</td>
      {actionColumn ? <td className="w-9 py-1 pl-1 text-right md:w-8">{children}</td> : null}
    </tr>
  );
}

/** Riepilogo dell'evento: incassi, spese (modificabili) e bilancio. */
export function EventSummary({
  balance,
  gifts,
  expenses,
  readOnly = false,
}: {
  balance: Balance;
  /** Omaggi: pezzi e valore a prezzo pieno (esclusi dagli sconti) */
  gifts: { pieces: number; valueCents: number };
  expenses: ExpenseRow[];
  readOnly?: boolean;
}) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  // Benzina: si scrivono i km di andata e ritorno, l'importo è la stima ACI (modificabile)
  const [km, setKm] = useState("");
  const [fuel, setFuel] = useState(false);
  const kmValue = fuel ? parseKm(km) : null;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const amountRef = useRef<HTMLInputElement>(null);
  const kmRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (fuel) kmRef.current?.focus();
  }, [fuel]);

  const add = () =>
    startTransition(async () => {
      setError(null);
      const res = await withProgress("Aggiunta spesa", EXPECTED_MS.expense, () =>
        addExpenseAction({ label: kmValue ? fuelExpenseLabel(kmValue) : label, amount }),
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setLabel("");
      setAmount("");
      setKm("");
      setFuel(false);
    });

  const remove = (e: ExpenseRow) =>
    startTransition(async () => {
      const res = await withProgress("Eliminazione spesa", EXPECTED_MS.expense, () =>
        removeExpenseAction(e.id),
      );
      if (!res.ok) toast.error(res.error);
    });

  return (
    <section
      aria-labelledby="riepilogo"
      className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1fr_1fr_16rem]"
    >
      <h2 id="riepilogo" className="sr-only">
        Riepilogo
      </h2>

      <div className="rounded-lg border border-linea bg-card px-4 py-3">
        <h3 className="pb-1 text-sm font-semibold">Incassi</h3>
        <table className="w-full text-sm">
          <tbody>
            <Row label="Contanti" value={formatEuro(balance.cash)} />
            <Row label="SumUp" value={formatEuro(balance.sumup)} />
            <Row
              label={
                <>
                  Vendite{" "}
                  {balance.cancelledCount > 0 ? (
                    <span className="text-xs text-muted-foreground">
                      ({balance.cancelledCount}{" "}
                      {balance.cancelledCount === 1 ? "annullata" : "annullate"})
                    </span>
                  ) : null}
                </>
              }
              value={balance.salesCount}
              muted
            />
            <Row label="Scontrino medio" value={formatEuro(balance.average)} muted />
            <Row
              label="Sconti concessi"
              value={formatEuro(balance.discounts - gifts.valueCents)}
              muted
            />
            {gifts.pieces > 0 ? (
              <Row
                label={`Omaggi (${gifts.pieces} ${gifts.pieces === 1 ? "pezzo" : "pezzi"})`}
                value={formatEuro(gifts.valueCents)}
                muted
              />
            ) : null}
            <Row label="Totale incassato" value={formatEuro(balance.income)} strong />
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border border-linea bg-card px-4 py-3">
        <h3 className="pb-1 text-sm font-semibold">Spese</h3>
        <table className="w-full text-sm">
          <tbody>
            {expenses.length === 0 ? (
              <tr>
                <td className="py-2 text-muted-foreground">Nessuna spesa inserita.</td>
              </tr>
            ) : (
              expenses.map((e) => (
                <Row
                  key={e.id}
                  label={
                    <>
                      {e.label}
                      {e.created_by_name ? (
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          · {e.created_by_name}
                        </span>
                      ) : null}
                    </>
                  }
                  value={formatEuro(e.amount_cents)}
                  actionColumn={!readOnly}
                >
                  {readOnly ? null : (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Togli la spesa ${e.label}`}
                      disabled={pending}
                      onClick={() => remove(e)}
                      className="text-muted-foreground hover:text-mattone max-md:size-9"
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </Row>
              ))
            )}
            {expenses.length > 0 ? (
              <Row
                label="Totale spese"
                value={formatEuro(balance.spent)}
                strong
                actionColumn={!readOnly}
              />
            ) : null}
          </tbody>
        </table>
        {readOnly ? null : (
          <form
            className="mt-3 flex flex-col gap-2 border-t border-linea pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            {/* Voci rapide: vanno a capo, sempre tutte visibili */}
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={label === s}
                  onClick={() => {
                    // Un secondo clic su Benzina torna alla descrizione libera
                    if (fuel && s === FUEL_LABEL) {
                      setFuel(false);
                      setLabel("");
                      return;
                    }
                    setLabel(s);
                    setFuel(s === FUEL_LABEL);
                    if (s !== FUEL_LABEL) amountRef.current?.focus();
                  }}
                  className={cn(
                    "shrink-0 rounded-sm border px-2 py-0.5 text-xs whitespace-nowrap transition-colors max-md:px-3 max-md:py-2",
                    label === s
                      ? "border-antracite bg-antracite text-crema"
                      : "border-linea text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
            {/* Telefono: descrizione a tutta larghezza, sotto importo e "Aggiungi" */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 md:flex">
              {/* Benzina: al posto della descrizione, i km (stesso spazio, niente salti) */}
              {fuel ? (
                <div className="relative col-span-2 flex-1">
                  <Input
                    ref={kmRef}
                    value={km}
                    onChange={(e) => {
                      setKm(e.target.value);
                      const v = parseKm(e.target.value);
                      setAmount(v ? (fuelCostCents(v) / 100).toFixed(2).replace(".", ",") : "");
                    }}
                    placeholder="Km andata e ritorno"
                    inputMode="numeric"
                    aria-label="Km percorsi, andata e ritorno"
                    aria-describedby="stima-benzina"
                    className="pr-10 md:h-8"
                  />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
                  >
                    km
                  </span>
                </div>
              ) : (
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Descrizione"
                  aria-label="Descrizione della spesa"
                  maxLength={60}
                  className="col-span-2 flex-1 md:h-8"
                />
              )}
              <Input
                ref={amountRef}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                inputMode="decimal"
                aria-label="Importo della spesa in euro"
                className="min-w-0 text-right md:h-8 md:w-24"
              />
              <Button
                type="submit"
                size="sm"
                className="max-md:h-10"
                disabled={pending || !label.trim() || !amount.trim()}
              >
                <Plus aria-hidden />
                Aggiungi
              </Button>
            </div>
            {/* Riga riservata: l'errore compare senza allungare la scheda */}
            <p
              id="stima-benzina"
              className={cn("min-h-4 text-xs", error ? "text-mattone" : "text-muted-foreground")}
            >
              {error ??
                (fuel ? `Stima ACI ${formatEuro(FUEL_CENTS_PER_KM)}/km, importo modificabile` : "")}
            </p>
          </form>
        )}
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-lg border border-linea bg-card px-4 py-3">
        <h3 className="text-sm font-semibold">Bilancio</h3>
        <table className="w-full text-sm">
          <tbody>
            <Row label="Incassato" value={formatEuro(balance.income)} muted />
            <Row
              label="Spese"
              value={balance.spent > 0 ? `−${formatEuro(balance.spent)}` : formatEuro(0)}
              muted
            />
          </tbody>
        </table>
        <div className="flex items-baseline justify-between border-t border-linea pt-2">
          <span className="text-sm">Netto</span>
          <span
            className={cn(
              "text-2xl font-semibold tabular-nums",
              balance.net < 0 ? "text-mattone" : "text-foreground",
            )}
          >
            {formatEuro(balance.net).replace("-", "−")}
          </span>
        </div>
      </div>
    </section>
  );
}
