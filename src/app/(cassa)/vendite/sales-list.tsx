"use client";

import { CHANNEL_PAYMENTS, PAYMENT_LABELS, type PaymentMethod } from "@/lib/direct-sales";
import { retryWhileBusy } from "@/components/busy-retry";
import { MoreHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatEuro } from "@/lib/money";
import type { SaleWithLines } from "@/lib/sales-repo";
import { formatDate, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { cancelSaleAction, changePaymentAction } from "./actions";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

const PAYMENT_LABEL = PAYMENT_LABELS;

function discountLabel(l: SaleWithLines["lines"][number]) {
  if (!l.discount_type || l.discount_cents === 0) return null;
  if (l.discount_type === "percent" && l.discount_value === 100) return "omaggio";
  return l.discount_type === "percent"
    ? `−${l.discount_value}%`
    : `−${formatEuro(l.discount_cents)}`;
}

export function SalesList({
  sales,
  readOnly = false,
  direct = false,
}: {
  sales: SaleWithLines[];
  readOnly?: boolean;
  /** Vendite dirette: data al posto dell'ora (possono essere di giorni diversi) */
  direct?: boolean;
}) {
  if (sales.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-linea px-4 py-10 text-center text-sm text-muted-foreground">
        {direct
          ? "Nessuna vendita diretta in questo anno. Le vendite fatte in cassa a mercatino spento compaiono qui."
          : "Nessuna vendita per questo evento. Le vendite confermate in cassa compaiono qui."}
      </p>
    );
  }
  return (
    <>
      {/* Telefono: una scheda per vendita */}
      <ul className="flex flex-col gap-2 md:hidden">
        {sales.map((s) => (
          <SaleCard key={s.sale.id} item={s} readOnly={readOnly} direct={direct} />
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-lg border border-linea bg-card md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-xs text-muted-foreground">
              <th scope="col" className="w-12 py-2 pl-4 font-normal">
                N.
              </th>
              <th scope="col" className={cn("py-2 font-normal", direct ? "w-24" : "w-16")}>
                {direct ? "Data" : "Ora"}
              </th>
              <th scope="col" className="w-24 py-2 font-normal">
                Operatore
              </th>
              <th scope="col" className="py-2 font-normal">
                Prodotti
              </th>
              <th scope="col" className="w-28 py-2 font-normal">
                Pagamento
              </th>
              <th scope="col" className="w-28 py-2 text-right font-normal">
                Totale
              </th>
              <th scope="col" className="w-14 py-2 pr-2">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {sales.map((s) => (
              <SaleRow key={s.sale.id} item={s} readOnly={readOnly} direct={direct} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Azioni su una vendita (cambio pagamento, annullamento), comuni a tabella e schede. */
function useSaleActions(sale: SaleWithLines["sale"]) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  // Metodi in cui si può cambiare: al mercatino contanti e SumUp, nelle vendite dirette anche PayPal
  const others = CHANNEL_PAYMENTS[sale.channel].filter((p) => p !== sale.payment);
  const direct = sale.channel === "diretta";

  const cancel = () =>
    startTransition(async () => {
      const res = await retryWhileBusy(() =>
        withProgress("Annullamento vendita", EXPECTED_MS.cancelSale, () =>
          cancelSaleAction(sale.id),
        ),
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setConfirming(false);
      toast.success(
        direct
          ? `Vendita diretta n. ${sale.event_number} annullata: pezzi rimessi in giacenza`
          : `Vendita n. ${sale.event_number} annullata: pezzi rimessi in giacenza e al banco`,
      );
    });

  const switchPayment = (to: PaymentMethod) =>
    startTransition(async () => {
      const res = await withProgress("Cambio pagamento", EXPECTED_MS.changePayment, () =>
        changePaymentAction(sale.id, to),
      );
      if (!res.ok) toast.error(res.error);
      else
        toast.success(
          `Vendita n. ${sale.event_number}: pagamento cambiato in ${PAYMENT_LABEL[to]}`,
        );
    });

  /** Testo della conferma di annullamento */
  const cancelQuestion = `Annullare la vendita n. ${sale.event_number} da ${formatEuro(sale.total_cents)}? I pezzi tornano in giacenza${direct ? "" : " e al banco"}.`;

  return { confirming, setConfirming, pending, others, cancel, switchPayment, cancelQuestion };
}

function SaleRow({
  item,
  readOnly,
  direct,
}: {
  item: SaleWithLines;
  readOnly: boolean;
  direct: boolean;
}) {
  const { sale, lines } = item;
  const cancelled = sale.status === "cancelled";
  const { confirming, setConfirming, pending, others, cancel, switchPayment, cancelQuestion } =
    useSaleActions(sale);
  const when = direct
    ? formatDate(new Date(sale.created_at))
    : formatTime(new Date(sale.created_at));

  const strike = cancelled && "text-muted-foreground line-through";

  return (
    <>
      {/* Annullata: resta nell'elenco, attenuata; non conta nei totali né blocca il carico */}
      <tr className={cn("align-top", cancelled && "opacity-45", pending && "opacity-60")}>
        <td className="py-2.5 pl-4 text-muted-foreground tabular-nums">{sale.event_number}</td>
        <td className="py-2.5 tabular-nums">{when}</td>
        <td className="py-2.5 pr-3">
          <span className={cn("block truncate", !sale.created_by_name && "text-muted-foreground")}>
            {sale.created_by_name ?? "—"}
          </span>
          {cancelled && sale.cancelled_by_name ? (
            <span className="block text-xs text-muted-foreground">
              annullata da {sale.cancelled_by_name}
              {sale.cancelled_at ? ` alle ${formatTime(new Date(sale.cancelled_at))}` : ""}
            </span>
          ) : null}
          {!cancelled && sale.payment_changed_by_name ? (
            <span className="block text-xs text-muted-foreground">
              pagamento cambiato da {sale.payment_changed_by_name}
            </span>
          ) : null}
        </td>
        <td className="py-2.5 pr-3">
          <ul className={cn("flex flex-col gap-0.5", strike)}>
            {lines.map((l) => (
              <li key={l.product_id}>
                <span className="tabular-nums">{l.qty} ×</span> {l.name}
                {discountLabel(l) ? (
                  <span className="ml-1.5 text-xs text-salvia-scura">{discountLabel(l)}</span>
                ) : null}
              </li>
            ))}
          </ul>
          {sale.customer_email || sale.customer_first_name || sale.customer_last_name ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {[sale.customer_first_name, sale.customer_last_name].filter(Boolean).join(" ")}
              {sale.customer_email
                ? `${sale.customer_first_name || sale.customer_last_name ? ", " : ""}${sale.customer_email}`
                : ""}
              {sale.brevo_status === "error" ? (
                <span className="text-mattone" title={sale.brevo_error ?? undefined}>
                  {" "}
                  (Brevo: da ritentare)
                </span>
              ) : null}
            </p>
          ) : null}
        </td>
        <td className="py-2.5">
          {cancelled ? (
            <Badge variant="destructive">Annullata</Badge>
          ) : (
            <Badge variant={sale.payment === "sumup" ? "secondary" : "outline"}>
              {PAYMENT_LABEL[sale.payment]}
            </Badge>
          )}
        </td>
        <td className={cn("py-2.5 text-right font-medium tabular-nums", strike)}>
          {formatEuro(sale.total_cents)}
        </td>
        <td className="py-1.5 pr-2 text-right">
          {cancelled || readOnly ? null : (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Azioni sulla vendita n. ${sale.event_number}`}
                    disabled={pending}
                  />
                }
              >
                <MoreHorizontal aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                {others.map((p) => (
                  <DropdownMenuItem key={p} onClick={() => switchPayment(p)}>
                    Cambia in {PAYMENT_LABEL[p]}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
                  Annulla vendita…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </td>
      </tr>
      {confirming ? (
        <tr className="bg-mattone-chiaro">
          <td colSpan={7} className="px-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex-1">{cancelQuestion}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                No, tienila
              </Button>
              <Button size="sm" variant="destructive" disabled={pending} onClick={cancel}>
                {pending ? "Annullamento…" : "Sì, annulla"}
              </Button>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function SaleCard({
  item,
  readOnly,
  direct,
}: {
  item: SaleWithLines;
  readOnly: boolean;
  direct: boolean;
}) {
  const { sale, lines } = item;
  const cancelled = sale.status === "cancelled";
  const { confirming, setConfirming, pending, others, cancel, switchPayment, cancelQuestion } =
    useSaleActions(sale);
  const when = direct
    ? formatDate(new Date(sale.created_at))
    : formatTime(new Date(sale.created_at));
  const strike = cancelled && "text-muted-foreground line-through";
  const customer = [
    [sale.customer_first_name, sale.customer_last_name].filter(Boolean).join(" "),
    sale.customer_email,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <li
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-linea bg-card p-3",
        cancelled && "opacity-45",
        pending && "opacity-60",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-xs text-muted-foreground">
            N. {sale.event_number} · {when}
            {sale.created_by_name ? ` · ${sale.created_by_name}` : ""}
          </p>
          <p className={cn("text-lg font-semibold tabular-nums", strike)}>
            {formatEuro(sale.total_cents)}
          </p>
        </div>
        {cancelled ? (
          <Badge variant="destructive">Annullata</Badge>
        ) : (
          <Badge variant={sale.payment === "sumup" ? "secondary" : "outline"}>
            {PAYMENT_LABEL[sale.payment]}
          </Badge>
        )}
        {cancelled || readOnly ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mt-1 -mr-1 size-10"
                  aria-label={`Azioni sulla vendita n. ${sale.event_number}`}
                  disabled={pending}
                />
              }
            >
              <MoreHorizontal aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              {others.map((p) => (
                <DropdownMenuItem key={p} className="h-11" onClick={() => switchPayment(p)}>
                  Cambia in {PAYMENT_LABEL[p]}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="h-11"
                variant="destructive"
                onClick={() => setConfirming(true)}
              >
                Annulla vendita…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <ul className={cn("flex flex-col gap-0.5 text-sm", strike)}>
        {lines.map((l) => (
          <li key={l.product_id}>
            <span className="tabular-nums">{l.qty} ×</span> {l.name}
            {discountLabel(l) ? (
              <span className="ml-1.5 text-xs text-salvia-scura">{discountLabel(l)}</span>
            ) : null}
          </li>
        ))}
      </ul>
      {customer ? (
        <p className="truncate text-xs text-muted-foreground">
          {customer}
          {sale.brevo_status === "error" ? (
            <span className="text-mattone"> (Brevo: da ritentare)</span>
          ) : null}
        </p>
      ) : null}
      {cancelled && sale.cancelled_by_name ? (
        <p className="text-xs text-muted-foreground">
          Annullata da {sale.cancelled_by_name}
          {sale.cancelled_at ? ` alle ${formatTime(new Date(sale.cancelled_at))}` : ""}
        </p>
      ) : null}
      {!cancelled && sale.payment_changed_by_name ? (
        <p className="text-xs text-muted-foreground">
          Pagamento cambiato da {sale.payment_changed_by_name}
        </p>
      ) : null}
      {confirming ? (
        <div className="flex flex-col gap-2 rounded-md bg-mattone-chiaro p-3 text-sm">
          <p>{cancelQuestion}</p>
          <div className="flex gap-2">
            <Button
              className="h-11 flex-1"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              No, tienila
            </Button>
            <Button
              className="h-11 flex-1"
              variant="destructive"
              disabled={pending}
              onClick={cancel}
            >
              {pending ? "Annullamento…" : "Sì, annulla"}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
