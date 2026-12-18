"use client";

import { ChevronDown, CircleAlert, MoreHorizontal } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { retryWhileBusy } from "@/components/busy-retry";
import { withProgress } from "@/components/progress-toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Segmented } from "@/components/ui/segmented";
import { CHANNEL_PAYMENTS, PAYMENT_LABELS, type PaymentMethod } from "@/lib/direct-sales";
import { formatEuro } from "@/lib/money";
import { EXPECTED_MS } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { deleteDirectSaleAction, markDirectSalePaidAction } from "./actions";

export interface DirectSaleView {
  id: string;
  number: number;
  /** "23 dic" */
  date: string;
  customer: string | null;
  payment: PaymentMethod;
  /** Venduta con pagamento in futuro, non ancora pagata */
  awaitingPayment: boolean;
  totalCents: number;
  /** "2 × Ambra", con l'eventuale sconto */
  lines: string[];
}

/**
 * Riga "Vendite dirette" dell'anno, che si apre a tendina sull'elenco delle vendite. Ogni vendita
 * si può solo eliminare (i pezzi tornano in giacenza): per cambiarla si elimina e si rifà in cassa.
 */
export function DirectSalesRow({
  label,
  detail,
  grossText,
  sales,
}: {
  label: string;
  detail: string | null;
  grossText: string;
  sales: DirectSaleView[];
}) {
  const awaiting = sales.filter((s) => s.awaitingPayment).length;
  // Con vendite in attesa di pagamento la tendina parte aperta: il pulsante si vede subito
  const [open, setOpen] = useState(awaiting > 0);
  const panelId = useId();
  return (
    <>
      <tr>
        <td className="py-1.5 pl-2">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            disabled={sales.length === 0}
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-black/[0.035] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">
                {label}
                {awaiting > 0 ? (
                  <span
                    title={awaitingText(awaiting)}
                    className="ml-1.5 inline-flex align-[-3px] text-ambra"
                  >
                    <CircleAlert aria-hidden className="size-4" />
                    <span className="sr-only">{awaitingText(awaiting)}</span>
                  </span>
                ) : null}
              </span>
              {detail ? (
                <span className="text-xs text-muted-foreground">
                  {detail}
                  {sales.length > 0 ? (open ? " · nascondi" : " · mostra le vendite") : ""}
                </span>
              ) : null}
            </span>
            {sales.length > 0 ? (
              <ChevronDown
                aria-hidden
                className={cn(
                  "ml-auto size-4 shrink-0 text-muted-foreground transition-transform",
                  open && "rotate-180",
                )}
              />
            ) : null}
          </button>
        </td>
        <td className="py-2.5 text-right tabular-nums">{grossText}</td>
        {/* Nessuna spesa: il netto è il lordo */}
        <td className="py-2.5 pr-4 text-right tabular-nums">{grossText}</td>
      </tr>
      {open ? (
        <tr id={panelId}>
          <td colSpan={3} className="bg-muted/60 px-4 py-3">
            <ul className="divide-y divide-linea">
              {sales.map((s) => (
                <DirectSaleItem key={s.id} sale={s} />
              ))}
            </ul>
            <p className="pt-2 text-xs text-muted-foreground">
              Una vendita diretta non si modifica: per cambiarla eliminala e rifalla in cassa.
            </p>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function DirectSaleItem({ sale }: { sale: DirectSaleView }) {
  const [confirming, setConfirming] = useState(false);
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>(sale.payment);
  const [pending, startTransition] = useTransition();

  const remove = () =>
    startTransition(async () => {
      const res = await retryWhileBusy(() =>
        withProgress("Eliminazione vendita", EXPECTED_MS.cancelSale, () =>
          deleteDirectSaleAction(sale.id),
        ),
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setConfirming(false);
      toast.success(`Vendita diretta n. ${sale.number} eliminata: pezzi rimessi in giacenza`);
    });

  const markPaid = () =>
    startTransition(async () => {
      const res = await markDirectSalePaidAction(sale.id, method);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setPaying(false);
      toast.success(
        `Pagamento ottenuto: ${formatEuro(sale.totalCents)} con ${PAYMENT_LABELS[method]}`,
      );
    });

  return (
    <li className={cn("flex flex-col gap-3 py-3 text-sm", pending && "opacity-60")}>
      <div className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          {/* Titolo: cliente e data; sotto, in piccolo, pagamento e prodotti */}
          <span className="block font-medium">
            {sale.customer ?? `Vendita n. ${sale.number}`} · {sale.date}
          </span>
          <span className="block text-xs text-muted-foreground">
            {sale.awaitingPayment ? (
              <span className="text-ambra">In attesa di pagamento</span>
            ) : (
              PAYMENT_LABELS[sale.payment]
            )}{" "}
            · {sale.lines.join(", ")}
          </span>
          {sale.awaitingPayment && !paying ? (
            // Sotto il testo, così sul telefono non stringe la riga
            <Button
              size="sm"
              variant="outline"
              className="mt-1.5 max-sm:h-10"
              disabled={pending}
              onClick={() => {
                setConfirming(false);
                setPaying(true);
              }}
            >
              Pagamento ottenuto
            </Button>
          ) : null}
        </span>
        <span className="shrink-0 pt-px font-medium tabular-nums">
          {formatEuro(sale.totalCents)}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="-my-1 -mr-2 max-md:size-10"
                aria-label={`Azioni sulla vendita diretta n. ${sale.number}`}
                disabled={pending}
              />
            }
          >
            <MoreHorizontal aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem
              className="max-md:h-11"
              variant="destructive"
              onClick={() => {
                setPaying(false);
                setConfirming(true);
              }}
            >
              Elimina…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {paying ? (
        <div className="flex flex-col gap-3 rounded-md bg-ambra-chiara p-4">
          <p>Pagamento di {formatEuro(sale.totalCents)} ottenuto con:</p>
          <Segmented
            label="Metodo di pagamento ricevuto"
            size="sm"
            value={method}
            onChange={setMethod}
            options={CHANNEL_PAYMENTS.diretta.map((p) => ({ value: p, label: PAYMENT_LABELS[p] }))}
            className="bg-card"
          />
          <div className="flex gap-2 sm:justify-end">
            <Button
              size="sm"
              variant="outline"
              className="max-sm:h-11 max-sm:flex-1"
              disabled={pending}
              onClick={() => setPaying(false)}
            >
              Annulla
            </Button>
            <Button
              size="sm"
              className="max-sm:h-11 max-sm:flex-1"
              disabled={pending}
              onClick={markPaid}
            >
              {pending ? "Conferma…" : "Conferma pagamento"}
            </Button>
          </div>
        </div>
      ) : null}
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-md bg-mattone-chiaro p-4 sm:flex-row sm:items-center">
          <p className="flex-1">
            Eliminare la vendita diretta n. {sale.number} da {formatEuro(sale.totalCents)}? I pezzi
            tornano in giacenza.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              className="max-sm:h-11 max-sm:flex-1"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              No, tienila
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="max-sm:h-11 max-sm:flex-1"
              disabled={pending}
              onClick={remove}
            >
              {pending ? "Eliminazione…" : "Sì, elimina"}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

const awaitingText = (n: number) =>
  n === 1 ? "1 vendita ancora da pagare" : `${n} vendite ancora da pagare`;
