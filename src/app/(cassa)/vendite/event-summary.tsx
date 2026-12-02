"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EXPENSE_SUGGESTIONS, type ExpenseRow } from "@/lib/expenses-repo";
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
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  muted?: boolean;
  strong?: boolean;
  children?: React.ReactNode;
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
        {/* Azioni (es. cestino) accanto alla voce: gli importi restano allineati a destra
            come nelle altre schede */}
        {children ? (
          <span className="flex items-center gap-1">
            <span className="min-w-0">{label}</span>
            {children}
          </span>
        ) : (
          label
        )}
      </th>
      <td className={cn("py-2 text-right tabular-nums", strong && "font-semibold")}>{value}</td>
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
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const amountRef = useRef<HTMLInputElement>(null);

  const add = () =>
    startTransition(async () => {
      setError(null);
      const res = await withProgress("Aggiunta spesa", EXPECTED_MS.expense, () =>
        addExpenseAction({ label, amount }),
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setLabel("");
      setAmount("");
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
                >
                  {readOnly ? null : (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Togli la spesa ${e.label}`}
                      disabled={pending}
                      onClick={() => remove(e)}
                      className="-my-1 text-muted-foreground hover:text-mattone max-md:size-9"
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </Row>
              ))
            )}
            {expenses.length > 0 ? (
              <Row label="Totale spese" value={formatEuro(balance.spent)} strong />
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
            {/* Telefono: voci rapide su una riga che scorre */}
            <div className="-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 max-md:[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] md:mx-0 md:flex-wrap md:px-0">
              {EXPENSE_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setLabel(s);
                    amountRef.current?.focus();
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
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Descrizione"
                aria-label="Descrizione della spesa"
                maxLength={60}
                className="col-span-2 h-8 flex-1 text-sm max-md:h-10"
              />
              <Input
                ref={amountRef}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                inputMode="decimal"
                aria-label="Importo della spesa in euro"
                className="h-8 min-w-0 text-right text-sm max-md:h-10 md:w-24"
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
            <p className="min-h-4 text-xs text-mattone">{error ?? ""}</p>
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
