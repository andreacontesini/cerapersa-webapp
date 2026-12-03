"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface OrderView {
  id: number;
  number: string;
  /** "23 dic" */
  date: string;
  customer: string | null;
  totalCents: number;
  shippingCents: number;
  refundedCents: number;
  /** Stato in italiano, solo se diverso da "completato" */
  status: string | null;
}

/**
 * Riga "Negozio online" dell'anno, che si apre a tendina sull'elenco degli ordini con il
 * totale di ognuno (quello pagato dal cliente, spedizione compresa).
 */
export function OnlineOrdersRow({
  label,
  detail,
  grossText,
  orders,
}: {
  label: string;
  detail: string | null;
  grossText: string;
  orders: OrderView[];
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <>
      <tr>
        <td className="py-1.5 pl-2">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            disabled={orders.length === 0}
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left outline-none hover:bg-black/[0.035] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">{label}</span>
              {detail ? (
                <span className="text-xs text-muted-foreground">
                  {detail}
                  {orders.length > 0 ? (open ? " · nascondi" : " · mostra gli ordini") : ""}
                </span>
              ) : null}
            </span>
            {orders.length > 0 ? (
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
        <td className="py-2.5 pr-4 text-right text-muted-foreground">—</td>
      </tr>
      {open ? (
        <tr id={panelId}>
          <td colSpan={3} className="bg-muted/60 px-4 py-2">
            <ul className="divide-y divide-linea">
              {orders.map((o) => (
                <li key={o.id} className="flex items-baseline gap-3 py-1.5 text-sm">
                  <span className="w-14 shrink-0 text-muted-foreground tabular-nums">
                    #{o.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{o.customer ?? "Cliente"}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[
                        o.date,
                        o.status,
                        o.shippingCents > 0 ? `spedizione ${formatEuro(o.shippingCents)}` : null,
                        o.refundedCents > 0 ? `rimborsati ${formatEuro(o.refundedCents)}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{formatEuro(o.totalCents)}</span>
                </li>
              ))}
            </ul>
            <p className="pt-2 text-xs text-muted-foreground">
              Totali pagati dai clienti, spedizione compresa. La riga dell&apos;anno conta solo i
              prodotti: senza spedizioni e rimborsi.
            </p>
          </td>
        </tr>
      ) : null}
    </>
  );
}
