"use client";

import { Bookmark, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  createReservationAction,
  updateReservationAction,
} from "@/app/(cassa)/prenotazioni/actions";
import { retryWhileBusy } from "@/components/busy-retry";
import { withProgress } from "@/components/progress-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cartTotals } from "@/lib/cart";
import { formatEuro } from "@/lib/money";
import { EXPECTED_MS } from "@/lib/progress";
import { RESERVATION_NAME_MAX, RESERVATION_NOTE_MAX } from "@/lib/reservations";
import { isoDateInRome } from "@/lib/time";
import { useCart, type CartReservation } from "@/stores/cart";

/** In cima al carrello: quale prenotazione si sta modificando o ritirando, con l'uscita. */
export function ReservationBanner({ reservation }: { reservation: CartReservation }) {
  const name = useCart((s) => s.reservationDetails.customerName);
  const clear = useCart((s) => s.clear);
  const pickup = reservation.mode === "pickup";
  return (
    <div className="flex items-start gap-3 border-b border-ambra/25 bg-ambra-chiara px-4 py-2.5">
      <Bookmark aria-hidden className="mt-0.5 size-4 shrink-0 text-ambra" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-ambra">
          {pickup ? "Ritiro" : "Modifica"} della prenotazione n. {reservation.number}
        </p>
        <p className="truncate">{name}</p>
        {pickup ? (
          <p className="text-xs text-muted-foreground">
            I pezzi sono già fuori dalla giacenza: la vendita non li scala di nuovo.
          </p>
        ) : null}
      </div>
      <Button
        variant="ghost"
        size="xs"
        className="-mr-1 shrink-0 max-md:h-10 max-md:px-3"
        aria-label={
          pickup ? "Esci dal ritiro della prenotazione" : "Esci dalla modifica della prenotazione"
        }
        onClick={() => {
          clear();
          toast(pickup ? "Ritiro lasciato in sospeso." : "Modifica annullata.", {
            description: "La prenotazione resta com'era.",
          });
        }}
      >
        <X aria-hidden />
        Esci
      </Button>
    </div>
  );
}

/**
 * Passaggio "prenotazione": nome del cliente (obbligatorio), giorno del ritiro e nota. Salva una
 * nuova prenotazione o le modifiche a quella aperta nel carrello.
 */
export function ReservationStep({ canSell, onSaved }: { canSell: boolean; onSaved: () => void }) {
  const cart = useCart();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const editing = cart.reservation?.mode === "edit";
  const details = cart.reservationDetails;
  const total = cartTotals(cart.lines).total;
  const blocker = !canSell
    ? "Senza connessione non si può prenotare."
    : details.customerName.trim() === ""
      ? "Scrivi il nome del cliente."
      : null;

  const save = () => {
    setError(null);
    const id = editing ? cart.reservation!.id : cart.ensureSaleId();
    const input = {
      id,
      customerName: details.customerName,
      note: details.note,
      pickupOn: details.pickupOn,
      lines: cart.lines,
    };
    startTransition(async () => {
      const res = await retryWhileBusy(() =>
        withProgress(
          editing ? "Salvataggio prenotazione" : "Registrazione prenotazione",
          EXPECTED_MS.sale,
          () => (editing ? updateReservationAction(input) : createReservationAction(input)),
        ),
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      cart.clear();
      onSaved();
      if (editing) {
        toast.success(`Prenotazione n. ${res.number} aggiornata.`);
        router.push("/prenotazioni");
      } else {
        toast.success(`Prenotazione n. ${res.number} salvata.`, {
          description: "I pezzi sono usciti dalla giacenza del sito.",
          action: { label: "Vedi", onClick: () => router.push("/prenotazioni") },
        });
      }
    });
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        <p className="text-sm text-muted-foreground">
          I pezzi escono subito dalla giacenza (e dal sito). Al ritiro diventano una vendita
          diretta; se annulli la prenotazione tornano disponibili.
        </p>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Nome del cliente</span>
          <Input
            value={details.customerName}
            maxLength={RESERVATION_NAME_MAX}
            autoComplete="off"
            autoFocus={!editing}
            onChange={(e) => cart.setReservationDetails({ customerName: e.target.value })}
          />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            <span className="font-medium">Ritiro previsto</span>{" "}
            <span className="text-muted-foreground">facoltativo</span>
          </span>
          <Input
            type="date"
            value={details.pickupOn}
            min={editing ? undefined : isoDateInRome()}
            onChange={(e) => cart.setReservationDetails({ pickupOn: e.target.value })}
            className="w-auto"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span>
            <span className="font-medium">Nota</span>{" "}
            <span className="text-muted-foreground">facoltativa</span>
          </span>
          <textarea
            value={details.note}
            maxLength={RESERVATION_NOTE_MAX}
            rows={3}
            onChange={(e) => cart.setReservationDetails({ note: e.target.value })}
            className="w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            placeholder="Es. telefono, colore della confezione…"
          />
        </label>
      </div>
      <div className="flex flex-col gap-2 border-t border-linea px-4 pt-3 pb-4 max-md:shadow-[0_-4px_12px_rgb(59_55_56/0.06)]">
        <Button size="xl" className="w-full" disabled={blocker !== null || pending} onClick={save}>
          {pending ? (
            "Salvataggio in corso…"
          ) : (
            <>
              {editing ? "Salva prenotazione" : "Conferma prenotazione"}
              {total > 0 ? (
                <span className="font-normal opacity-80">· {formatEuro(total)}</span>
              ) : null}
            </>
          )}
        </Button>
        {error ? (
          <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
            {error} Il carrello è intatto: puoi riprovare.
          </p>
        ) : null}
        <p className="h-4 text-center text-xs text-muted-foreground">{blocker ?? ""}</p>
      </div>
    </>
  );
}
