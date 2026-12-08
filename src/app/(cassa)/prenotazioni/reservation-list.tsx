"use client";

import { CalendarClock, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { retryWhileBusy } from "@/components/busy-retry";
import { CARD_PADDING } from "@/components/layout/page";
import { withProgress } from "@/components/progress-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { lineTotal, type CartLine } from "@/lib/cart";
import { formatEuro } from "@/lib/money";
import { EXPECTED_MS } from "@/lib/progress";
import { qtyByProduct } from "@/lib/reservations";
import { formatEventDate } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useCart } from "@/stores/cart";
import { cancelReservationAction } from "./actions";

export interface ReservationView {
  id: string;
  number: number;
  customerName: string;
  note: string;
  /** AAAA-MM-GG, vuoto = non deciso */
  pickupOn: string;
  /** Giorno di ritiro già passato */
  overdue: boolean;
  today: boolean;
  createdOn: string;
  createdBy: string | null;
  lines: CartLine[];
  totalCents: number;
  /** Scrittura su WooCommerce rimasta a metà: di una modifica (o creazione) o dell'annullamento */
  incomplete: "edit" | "cancel" | null;
}

export function ReservationList({
  items,
  eventActive,
}: {
  items: ReservationView[];
  eventActive: boolean;
}) {
  if (items.length === 0) {
    return (
      <div
        className={cn(
          "flex flex-col items-center gap-3 rounded-lg border border-dashed border-linea text-center",
          CARD_PADDING,
          "py-10 md:py-12",
        )}
      >
        <p className="text-muted-foreground">Nessuna prenotazione aperta.</p>
        {eventActive ? null : (
          <Button variant="outline" size="sm" render={<Link href="/" />}>
            Vai alla cassa
          </Button>
        )}
      </div>
    );
  }
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {items.map((r) => (
        <ReservationCard key={r.id} r={r} eventActive={eventActive} />
      ))}
    </ul>
  );
}

function ReservationCard({ r, eventActive }: { r: ReservationView; eventActive: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const pieces = r.lines.reduce((n, l) => n + l.qty, 0);

  // Carica la prenotazione nel carrello della cassa (modifica dei pezzi o ritiro)
  const openInCart = async (mode: "edit" | "pickup") => {
    await useCart.persist.rehydrate();
    const cart = useCart.getState();
    if (
      cart.lines.length > 0 &&
      cart.reservation?.id !== r.id &&
      !window.confirm("Nel carrello della cassa ci sono già dei prodotti: li sostituisco?")
    ) {
      return;
    }
    cart.loadReservation({
      id: r.id,
      number: r.number,
      mode,
      originalQty: Object.fromEntries(qtyByProduct(r.lines)),
      lines: r.lines,
      customerName: r.customerName,
      note: r.note,
      pickupOn: r.pickupOn,
    });
    router.push("/");
  };

  const cancel = () =>
    startTransition(async () => {
      const res = await retryWhileBusy(() =>
        withProgress("Annullamento prenotazione", EXPECTED_MS.cancelSale, () =>
          cancelReservationAction(r.id),
        ),
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setConfirming(false);
      toast.success(`Prenotazione n. ${r.number} annullata: i pezzi sono tornati in giacenza.`);
    });

  return (
    <li
      className={cn(
        "flex flex-col gap-4 rounded-lg border bg-card",
        CARD_PADDING,
        r.overdue ? "border-mattone/40" : "border-linea",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate text-md font-semibold">{r.customerName}</h2>
          <p className="text-xs text-muted-foreground">
            n. {r.number} · prenotata il {r.createdOn}
            {r.createdBy ? ` da ${r.createdBy}` : ""}
          </p>
        </div>
        <span className="shrink-0 text-lg font-semibold tabular-nums">
          {formatEuro(r.totalCents)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <CalendarClock aria-hidden className="size-4 text-muted-foreground" />
        {r.pickupOn ? (
          <>
            <span className="inline-block first-letter:uppercase">
              Ritiro {formatEventDate(r.pickupOn)}
            </span>
            {r.overdue ? <Badge variant="destructive">Ritiro scaduto</Badge> : null}
            {r.today ? <Badge>Oggi</Badge> : null}
          </>
        ) : (
          <span className="text-muted-foreground">Giorno del ritiro non deciso</span>
        )}
      </div>

      <ul className="flex flex-col divide-y divide-linea rounded-md border border-linea text-sm">
        {r.lines.map((l) => (
          <li key={l.productId} className="flex items-baseline justify-between gap-3 px-3 py-2.5">
            <span className="min-w-0">
              <span className="tabular-nums">{l.qty} ×</span> {l.name}
              {l.discount ? <span className="text-salvia-scura"> · scontato</span> : null}
            </span>
            <span className="shrink-0 tabular-nums">{formatEuro(lineTotal(l))}</span>
          </li>
        ))}
      </ul>
      <p className="-mt-2 text-xs text-muted-foreground">
        {pieces} {pieces === 1 ? "pezzo" : "pezzi"} messi da parte
      </p>

      {r.note ? (
        <p className="rounded-md bg-muted px-3 py-2 text-sm whitespace-pre-line">{r.note}</p>
      ) : null}

      {r.incomplete ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {r.incomplete === "cancel"
            ? "L'annullamento non è finito (WooCommerce non ha risposto): riprova con Annulla prenotazione."
            : "L'ultima scrittura su WooCommerce non è andata a buon fine: apri Modifica e salva di nuovo (o annulla la prenotazione)."}
        </p>
      ) : null}

      {confirming ? (
        <div className="flex flex-col gap-3 rounded-md bg-mattone-chiaro p-3 text-sm">
          <p>
            Annullare la prenotazione di {r.customerName}? I pezzi tornano in giacenza e sul sito.
          </p>
          <div className="flex flex-wrap gap-2">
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
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={eventActive || r.incomplete !== null}
            onClick={() => void openInCart("pickup")}
          >
            <ShoppingBag aria-hidden />
            Ritirata: vai al pagamento
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={eventActive || r.incomplete === "cancel"}
            onClick={() => void openInCart("edit")}
          >
            Modifica
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto text-mattone"
            onClick={() => setConfirming(true)}
          >
            Annulla prenotazione
          </Button>
        </div>
      )}
    </li>
  );
}
