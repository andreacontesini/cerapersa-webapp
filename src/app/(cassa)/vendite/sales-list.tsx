"use client";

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
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { cancelSaleAction, changePaymentAction } from "./actions";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

const PAYMENT_LABEL = { contanti: "Contanti", sumup: "SumUp" } as const;

function discountLabel(l: SaleWithLines["lines"][number]) {
  if (!l.discount_type || l.discount_cents === 0) return null;
  return l.discount_type === "percent"
    ? `−${l.discount_value}%`
    : `−${formatEuro(l.discount_cents)}`;
}

export function SalesList({
  sales,
  readOnly = false,
}: {
  sales: SaleWithLines[];
  readOnly?: boolean;
}) {
  if (sales.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-linea px-4 py-10 text-center text-sm text-muted-foreground">
        Nessuna vendita per questo evento. Le vendite confermate in cassa compaiono qui.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-linea bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-linea text-left text-xs text-muted-foreground">
            <th scope="col" className="w-12 py-2 pl-4 font-normal">
              N.
            </th>
            <th scope="col" className="w-16 py-2 font-normal">
              Ora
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
            <SaleRow key={s.sale.id} item={s} readOnly={readOnly} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SaleRow({ item, readOnly }: { item: SaleWithLines; readOnly: boolean }) {
  const { sale, lines } = item;
  const cancelled = sale.status === "cancelled";
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const other = sale.payment === "contanti" ? "sumup" : "contanti";

  const cancel = () =>
    startTransition(async () => {
      const res = await withProgress("Annullamento vendita", EXPECTED_MS.cancelSale, () =>
        cancelSaleAction(sale.id),
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setConfirming(false);
      toast.success(`Vendita n. ${sale.number} annullata: pezzi rimessi in giacenza e al banco`);
    });

  const switchPayment = () =>
    startTransition(async () => {
      const res = await withProgress("Cambio pagamento", EXPECTED_MS.changePayment, () =>
        changePaymentAction(sale.id, other),
      );
      if (!res.ok) toast.error(res.error);
      else
        toast.success(`Vendita n. ${sale.number}: pagamento cambiato in ${PAYMENT_LABEL[other]}`);
    });

  const strike = cancelled && "text-muted-foreground line-through";

  return (
    <>
      <tr className={cn("align-top", cancelled && "bg-muted/50", pending && "opacity-60")}>
        <td className="py-2.5 pl-4 text-muted-foreground tabular-nums">{sale.number}</td>
        <td className="py-2.5 tabular-nums">{formatTime(new Date(sale.created_at))}</td>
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
                    aria-label={`Azioni sulla vendita n. ${sale.number}`}
                    disabled={pending}
                  />
                }
              >
                <MoreHorizontal aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuItem onClick={switchPayment}>
                  Cambia in {PAYMENT_LABEL[other]}
                </DropdownMenuItem>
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
              <span className="flex-1">
                Annullare la vendita n. {sale.number} da {formatEuro(sale.total_cents)}? I pezzi
                tornano in giacenza e al banco.
              </span>
              <Button
                size="sm"
                variant="ghost"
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
