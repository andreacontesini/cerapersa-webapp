"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatEuro } from "@/lib/money";
import type { SaleWithLines } from "@/lib/sales-repo";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { cancelSaleAction, changePaymentAction } from "./actions";

const PAYMENT_LABEL = { contanti: "Contanti", sumup: "SumUp" } as const;

function discountLabel(l: SaleWithLines["lines"][number]) {
  if (!l.discount_type || l.discount_cents === 0) return null;
  return l.discount_type === "percent"
    ? `sconto ${l.discount_value}%`
    : `sconto ${formatEuro(l.discount_cents)}`;
}

export function SalesList({ sales }: { sales: SaleWithLines[] }) {
  if (sales.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-linea px-4 py-10 text-center text-muted-foreground">
        Nessuna vendita per questo evento. Le vendite confermate in cassa compaiono qui.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-lg border border-linea bg-card">
      <div className="hidden grid-cols-[3rem_3.5rem_1fr_6rem_6rem_12rem] gap-3 border-b border-linea px-4 py-2 text-xs text-muted-foreground md:grid">
        <span>N.</span>
        <span>Ora</span>
        <span>Prodotti</span>
        <span>Pagamento</span>
        <span className="text-right">Totale</span>
        <span />
      </div>
      <ul className="divide-y divide-linea">
        {sales.map((s) => (
          <SaleRow key={s.sale.id} item={s} />
        ))}
      </ul>
    </div>
  );
}

function SaleRow({ item }: { item: SaleWithLines }) {
  const { sale, lines } = item;
  const cancelled = sale.status === "cancelled";
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const other = sale.payment === "contanti" ? "sumup" : "contanti";

  const cancel = () =>
    startTransition(async () => {
      const res = await cancelSaleAction(sale.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setConfirming(false);
      toast.success(`Vendita n. ${sale.number} annullata: pezzi rimessi in giacenza e al banco`);
    });

  const switchPayment = () =>
    startTransition(async () => {
      const res = await changePaymentAction(sale.id, other);
      if (!res.ok) toast.error(res.error);
      else
        toast.success(`Vendita n. ${sale.number}: pagamento corretto in ${PAYMENT_LABEL[other]}`);
    });

  return (
    <li className={cn("flex flex-col gap-2 px-4 py-3", cancelled && "bg-muted/60")}>
      <div className="grid grid-cols-[3rem_1fr_auto] items-start gap-3 md:grid-cols-[3rem_3.5rem_1fr_6rem_6rem_12rem]">
        <span className="text-sm text-muted-foreground">{sale.number}</span>
        <span className="hidden text-sm md:block">{formatTime(new Date(sale.created_at))}</span>
        <div
          className={cn(
            "flex min-w-0 flex-col gap-0.5",
            cancelled && "text-muted-foreground line-through",
          )}
        >
          {lines.map((l) => (
            <span key={l.product_id} className="text-sm">
              {l.qty} × {l.name}
              {discountLabel(l) ? (
                <span className="text-xs text-salvia-scura"> ({discountLabel(l)})</span>
              ) : null}
            </span>
          ))}
          {sale.customer_email ? (
            <span className="truncate text-xs text-muted-foreground">{sale.customer_email}</span>
          ) : null}
          <span className="text-xs text-muted-foreground md:hidden">
            {formatTime(new Date(sale.created_at))}, {PAYMENT_LABEL[sale.payment]}
          </span>
        </div>
        <div className="hidden items-start gap-1.5 md:flex">
          <Badge variant={sale.payment === "sumup" ? "secondary" : "outline"}>
            {PAYMENT_LABEL[sale.payment]}
          </Badge>
        </div>
        <span
          className={cn(
            "text-right font-medium",
            cancelled && "text-muted-foreground line-through",
          )}
        >
          {formatEuro(sale.total_cents)}
        </span>
        <div className="col-span-3 flex justify-end gap-1 md:col-span-1">
          {cancelled ? (
            <Badge variant="destructive">Annullata</Badge>
          ) : (
            <>
              <Button
                variant="ghost"
                size="xs"
                className="text-muted-foreground"
                disabled={pending}
                onClick={switchPayment}
                title={`Il pagamento diventa ${PAYMENT_LABEL[other]}`}
              >
                Correggi pagamento
              </Button>
              <Button
                variant="ghost"
                size="xs"
                className="text-mattone"
                disabled={pending}
                onClick={() => setConfirming(true)}
              >
                Annulla
              </Button>
            </>
          )}
        </div>
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-mattone-chiaro px-3 py-2 text-sm">
          <span className="flex-1">
            Annullare la vendita n. {sale.number} da {formatEuro(sale.total_cents)}? I pezzi tornano
            in giacenza e al banco.
          </span>
          <Button size="xs" variant="destructive" disabled={pending} onClick={cancel}>
            {pending ? "Annullamento…" : "Sì, annulla"}
          </Button>
          <Button size="xs" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
            No
          </Button>
        </div>
      ) : null}
    </li>
  );
}
