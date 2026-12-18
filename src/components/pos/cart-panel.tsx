"use client";

import { retryWhileBusy } from "@/components/busy-retry";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Minus,
  Percent,
  Plus,
  Trash2,
} from "lucide-react";
import { useState, useTransition } from "react";
import { confirmSale } from "@/app/(cassa)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import {
  cartTotals,
  changeDue,
  checkoutBlocker,
  compactCashOptions,
  GIFT,
  isGift,
  lineDiscountCents,
  lineSubtotal,
  lineTotal,
  remainingToAdd,
  isValidEmail,
  validateDiscount,
  type CartLine,
  type Discount,
  type LineCategory,
  type PaymentMethod,
} from "@/lib/cart";
import { DIRECT_EVENT_ID, PAYMENT_LABELS, PAYPAL_LINK } from "@/lib/direct-sales";
import { toast } from "sonner";
import { isoDateInRome } from "@/lib/time";
import { centsToInput, formatEuro, parseEuroInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useCart } from "@/stores/cart";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";
import { ReservationBanner, ReservationStep } from "./reservation-cart";

export function CartPanel({
  eventId,
  direct = false,
  stockOf,
  canSell,
  onSold,
  onClose,
  className,
}: {
  eventId: string;
  /** Vendita diretta (a mercatino spento): anche PayPal, niente conferme, data della vendita */
  direct?: boolean;
  /** Pezzi al banco per prodotto (null = senza limite) */
  stockOf: (productId: number) => number | null;
  canSell: boolean;
  /** Dopo una vendita riuscita: aggiorna le giacenze */
  onSold: () => void;
  /** Telefono: chiude il carrello a tutto schermo e torna ai prodotti */
  onClose?: () => void;
  className?: string;
}) {
  const cart = useCart();
  const [pending, startTransition] = useTransition();
  const [saleError, setSaleError] = useState<string | null>(null);
  const [done, setDone] = useState<CompletedSale | null>(null);
  const totals = cartTotals(cart.lines);
  // Solo omaggi: niente da incassare, il metodo di pagamento non serve
  const free = cart.lines.length > 0 && totals.total === 0;
  const payment = free ? (cart.payment ?? "contanti") : cart.payment;
  // Vendita diretta pagata più avanti (resta "in attesa" nelle Statistiche)
  const later = direct && cart.payLater && !free;
  const blocker = checkoutBlocker({
    lines: cart.lines,
    payment: cart.payment,
    cashReceivedCents: cart.cashReceivedCents,
    sumupConfirmed: cart.sumupConfirmed,
    online: canSell,
    customerEmail: cart.customerEmail,
    direct,
    payLater: later,
  });

  // Prenotazione aperta nel carrello: modifica dei pezzi o ritiro
  const reservation = direct ? cart.reservation : null;
  const editingReservation = reservation?.mode === "edit";
  const pickup = reservation?.mode === "pickup";
  // Le prenotazioni sono solo di prodotti del magazzino
  const hasCustom = cart.lines.some((l) => l.productId < 0);

  // Due passaggi: prima i prodotti, poi cliente e pagamento (a carrello vuoto si torna ai prodotti).
  // Vendita diretta: al posto del pagamento si può prenotare
  const [step, setStep] = useState<"prodotti" | "pagamento" | "prenotazione">("prodotti");
  const paying = step === "pagamento" && cart.lines.length > 0 && !editingReservation;
  const reserving =
    direct && step === "prenotazione" && cart.lines.length > 0 && !pickup && !hasCustom;
  const secondStep = paying || reserving;
  // Un prodotto aggiunto durante il pagamento (dal Mac la griglia resta a portata): si torna alle
  // righe, così si vede che cosa è cambiato
  const [seenPieces, setSeenPieces] = useState(totals.pieces);
  if (seenPieces !== totals.pieces) {
    setSeenPieces(totals.pieces);
    if (totals.pieces > seenPieces && step === "pagamento") setStep("prodotti");
  }

  return (
    <aside
      aria-label="Carrello"
      className={cn("flex min-h-0 flex-col border-l border-linea bg-card", className)}
    >
      <div className="flex items-center justify-between gap-2 border-b border-linea px-4 py-3">
        {secondStep ? (
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 size-10 md:size-8"
            aria-label="Torna ai prodotti del carrello"
            onClick={() => setStep("prodotti")}
          >
            <ChevronLeft aria-hidden className="size-5" />
          </Button>
        ) : onClose ? (
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 size-10 md:hidden"
            aria-label="Torna ai prodotti"
            onClick={onClose}
          >
            <ChevronDown aria-hidden className="size-5" />
          </Button>
        ) : null}
        <h2 className="mr-auto text-md font-semibold">
          {paying ? "Pagamento" : reserving ? "Prenotazione" : "Carrello"}
          {totals.pieces > 0 ? (
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">
              {totals.pieces} {totals.pieces === 1 ? "pezzo" : "pezzi"}
            </span>
          ) : null}
        </h2>
        {secondStep ? (
          // Nel pagamento al posto di "Svuota": solo la cifra del totale
          <span className="text-lg leading-6 font-semibold tabular-nums">
            {formatEuro(totals.total)}
          </span>
        ) : (
          // Sempre al suo posto (invisibile a carrello vuoto): l'intestazione non cambia altezza
          <Button
            variant="ghost"
            size="xs"
            className={cn(
              "text-muted-foreground max-md:h-10 max-md:px-3",
              (cart.lines.length === 0 || reservation) && "invisible",
            )}
            onClick={cart.clear}
            tabIndex={cart.lines.length === 0 || reservation ? -1 : undefined}
            aria-hidden={cart.lines.length === 0 || reservation ? true : undefined}
          >
            Svuota
          </Button>
        )}
      </div>

      {reservation ? <ReservationBanner reservation={reservation} /> : null}

      {reserving ? (
        <ReservationStep
          canSell={canSell}
          onSaved={() => {
            setStep("prodotti");
            onSold();
            onClose?.();
          }}
        />
      ) : paying ? (
        <>
          {/* Passaggio 2: cliente, data e pagamento; "Conferma vendita" resta in fondo */}
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
            <CustomerFields />

            {direct ? <SaleDate /> : null}
            {direct ? <PayLaterToggle disabled={free} /> : null}

            <div className="flex flex-col gap-3">
              <Segmented
                label="Metodo di pagamento"
                value={cart.payment}
                onChange={cart.setPayment}
                disabled={free}
                options={
                  direct
                    ? [
                        { value: "contanti", label: "Contanti" },
                        { value: "sumup", label: "SumUp" },
                        { value: "paypal", label: "PayPal" },
                      ]
                    : [
                        { value: "contanti", label: "Contanti" },
                        { value: "sumup", label: "SumUp" },
                      ]
                }
              />

              {/* Contanti e SumUp nella stessa cella, sovrapposti: lo spazio è sempre quello del
                  riquadro più alto, quindi scegliere o cambiare metodo non sposta niente */}
              <div className="grid [&>*]:[grid-area:1/1]">
                <PaymentPanel visible={cart.payment === "contanti" && !free && !later}>
                  <CashBox total={totals.total} />
                </PaymentPanel>
                <PaymentPanel visible={cart.payment === "sumup" && !free && !later}>
                  {direct ? (
                    <DirectPaymentBox total={totals.total} method="SumUp" />
                  ) : (
                    <SumupBox total={totals.total} />
                  )}
                </PaymentPanel>
                <PaymentPanel visible={cart.payment === "paypal" && !free && !later}>
                  <DirectPaymentBox total={totals.total} method="PayPal" />
                </PaymentPanel>
                <PaymentPanel visible={later && cart.payment !== null}>
                  <PayLaterBox
                    total={totals.total}
                    method={cart.payment ? PAYMENT_LABELS[cart.payment] : ""}
                  />
                </PaymentPanel>
                {cart.payment === null || free ? (
                  <p className="flex items-center justify-center rounded-md border border-dashed border-linea px-4 text-center text-sm text-muted-foreground">
                    {free
                      ? "Solo omaggi: niente da incassare."
                      : direct
                        ? "Scegli Contanti, SumUp o PayPal."
                        : "Scegli Contanti o SumUp."}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-linea px-4 pt-3 pb-4 max-md:shadow-[0_-4px_12px_rgb(59_55_56/0.06)]">
            <Button
              size="xl"
              className="w-full"
              disabled={blocker !== null || pending}
              onClick={() => {
                setSaleError(null);
                const saleId = cart.ensureSaleId();
                const snapshot: CompletedSale = {
                  saleNumber: 0,
                  totalCents: totals.total,
                  payment: payment!,
                  payLater: later,
                  changeCents:
                    !free && !later && cart.payment === "contanti"
                      ? changeDue(totals.total, cart.cashReceivedCents)
                      : null,
                  email: cart.customerEmail.trim() || null,
                  soldOn:
                    direct && cart.soldOn && cart.soldOn !== isoDateInRome() ? cart.soldOn : null,
                };
                startTransition(async () => {
                  const res = await retryWhileBusy(() =>
                    withProgress("Registrazione vendita", EXPECTED_MS.sale, () =>
                      confirmSale({
                        saleId,
                        eventId: direct ? DIRECT_EVENT_ID : eventId,
                        ...(direct
                          ? {
                              channel: "diretta",
                              soldOn: cart.soldOn || undefined,
                              payLater: later,
                              ...(pickup ? { reservationId: reservation!.id } : {}),
                            }
                          : {}),
                        payment,
                        customerEmail: cart.customerEmail,
                        customerFirstName: cart.customerFirstName,
                        customerLastName: cart.customerLastName,
                        cashReceivedCents:
                          !free && !later && cart.payment === "contanti"
                            ? cart.cashReceivedCents
                            : null,
                        expectedTotalCents: totals.total,
                        lines: cart.lines,
                      }),
                    ),
                  );
                  if (!res.ok) {
                    setSaleError(res.error);
                    return;
                  }
                  setDone({ ...snapshot, saleNumber: res.sale.saleNumber });
                  cart.clear();
                  setStep("prodotti");
                  onSold();
                });
              }}
            >
              {pending ? (
                "Registrazione in corso…"
              ) : (
                <>
                  Conferma vendita
                  {/* Il totale resta visibile anche quando sopra si scorre */}
                  {totals.total > 0 ? (
                    <span className="font-normal opacity-80">· {formatEuro(totals.total)}</span>
                  ) : null}
                </>
              )}
            </Button>
            {saleError ? (
              <p
                role="alert"
                className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone"
              >
                {saleError} Il carrello è intatto: puoi riprovare.
              </p>
            ) : null}
            {/* Riga sempre riservata: il motivo del blocco compare senza spostare il pulsante */}
            <p className="h-4 text-center text-xs text-muted-foreground">{blocker ?? ""}</p>
          </div>
        </>
      ) : (
        <>
          {/* Passaggio 1: solo i prodotti, con tutto lo spazio per le righe */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {cart.lines.length === 0 ? (
              <p className="px-4 py-10 text-center text-muted-foreground">
                Tocca un prodotto per aggiungerlo.
              </p>
            ) : (
              <ul className="divide-y divide-linea">
                {cart.lines.map((l) => (
                  <CartRow
                    key={l.productId}
                    line={l}
                    stock={stockOf(l.productId)}
                    lockQty={pickup}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-linea px-4 pt-3 pb-4 max-md:shadow-[0_-4px_12px_rgb(59_55_56/0.06)]">
            {/* Sconti sulla stessa riga del totale: nessuna riga in più, niente spostamenti */}
            <div className="flex items-baseline gap-2">
              <span className="text-sm text-muted-foreground">Totale</span>
              <span className="min-w-0 flex-1 truncate text-xs text-salvia-scura tabular-nums">
                {totals.discount > 0 ? `sconti −${formatEuro(totals.discount)}` : ""}
              </span>
              <span className="text-xl font-semibold tabular-nums">{formatEuro(totals.total)}</span>
            </div>
            {editingReservation ? (
              <Button
                size="xl"
                className="w-full"
                disabled={cart.lines.length === 0}
                onClick={() => setStep("prenotazione")}
              >
                Avanti
                <ChevronRight aria-hidden />
              </Button>
            ) : (
              <Button
                size="xl"
                className="w-full"
                disabled={cart.lines.length === 0}
                onClick={() => {
                  setSaleError(null);
                  setStep("pagamento");
                }}
              >
                {pickup ? "Vai al pagamento del ritiro" : "Vai al pagamento"}
                <ChevronRight aria-hidden />
              </Button>
            )}
            {direct && !reservation ? (
              <>
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full"
                  disabled={cart.lines.length === 0 || hasCustom}
                  onClick={() => setStep("prenotazione")}
                >
                  <Bookmark aria-hidden />
                  Prenota per un cliente
                </Button>
                {hasCustom ? (
                  <p className="text-center text-xs text-muted-foreground">
                    I prodotti personalizzati non si possono prenotare.
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        </>
      )}
      {done ? (
        <SaleDone
          sale={done}
          onNext={() => {
            setDone(null);
            // Telefono: nuova vendita = di nuovo la griglia dei prodotti
            onClose?.();
          }}
        />
      ) : null}
    </aside>
  );
}

interface CompletedSale {
  saleNumber: number;
  totalCents: number;
  payment: PaymentMethod;
  /** Vendita diretta da pagare più avanti */
  payLater: boolean;
  changeCents: number | null;
  email: string | null;
  /** Vendita diretta registrata con un giorno passato */
  soldOn: string | null;
}

/** Conferma a tutto schermo: numero d'ordine, incasso e resto. */
function SaleDone({ sale, onNext }: { sale: CompletedSale; onNext: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-done-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-antracite/40 p-4 backdrop-blur-[2px]"
    >
      <div className="flex w-full max-w-sm flex-col gap-5 rounded-lg border border-linea bg-card p-6 shadow-[0_12px_40px_rgb(59_55_56/0.18)]">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-salvia-chiara text-salvia-scura">
            <Check aria-hidden className="size-5" />
          </span>
          <div>
            <h2 id="sale-done-title" className="text-lg font-semibold">
              Vendita registrata
            </h2>
            <p className="text-sm text-muted-foreground">Vendita n. {sale.saleNumber}</p>
          </div>
        </div>
        <dl className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <dt className="text-sm text-muted-foreground">
              {sale.totalCents === 0
                ? "Omaggio, niente da incassare"
                : sale.payLater
                  ? `In attesa di pagamento (${PAYMENT_LABELS[sale.payment]})`
                  : sale.payment === "contanti"
                    ? "Incassato in contanti"
                    : sale.payment === "paypal"
                      ? "Incassato con PayPal"
                      : "Incassato con SumUp"}
            </dt>
            <dd className="text-xl font-semibold">{formatEuro(sale.totalCents)}</dd>
          </div>
          {sale.changeCents !== null ? (
            <div className="flex items-baseline justify-between">
              <dt className="text-sm text-muted-foreground">Resto da dare</dt>
              <dd className="text-xl font-semibold">{formatEuro(sale.changeCents)}</dd>
            </div>
          ) : null}
          {sale.soldOn ? (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-sm text-muted-foreground">Data della vendita</dt>
              <dd className="text-sm">{sale.soldOn.split("-").reverse().join("/")}</dd>
            </div>
          ) : null}
          {sale.email ? (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-sm text-muted-foreground">Cliente</dt>
              <dd className="truncate text-sm">{sale.email}</dd>
            </div>
          ) : null}
        </dl>
        <Button size="lg" autoFocus onClick={onNext}>
          Nuova vendita
        </Button>
      </div>
    </div>
  );
}

/** Categoria scelta per un prodotto personalizzato */
const CATEGORY_LABEL: Record<LineCategory, string> = {
  candele: "Candela",
  spray: "Spray",
  altro: "Altro",
};

function CartRow({
  line,
  stock,
  lockQty = false,
}: {
  line: CartLine;
  stock: number | null;
  /** Ritiro di una prenotazione: i pezzi non si cambiano (si cambiano con Modifica) */
  lockQty?: boolean;
}) {
  const { setQty, remove, setDiscount } = useCart();
  const [editing, setEditing] = useState(false);
  const canAddMore = remainingToAdd(stock, line.qty) !== 0;
  const discount = lineDiscountCents(line);
  const gift = isGift(line.discount);

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{line.name}</p>
          <p className="text-xs text-muted-foreground">
            {line.category ? `${CATEGORY_LABEL[line.category]} · ` : null}
            {formatEuro(line.unitPriceCents)} cad.
            {gift ? (
              <span className="text-salvia-scura">, omaggio</span>
            ) : line.discount ? (
              <span className="text-salvia-scura">
                , sconto{" "}
                {line.discount.type === "percent"
                  ? `${line.discount.percent}%`
                  : formatEuro(line.discount.cents)}
              </span>
            ) : null}
          </p>
        </div>
        <div className="text-right">
          <p className="font-medium">{formatEuro(lineTotal(line))}</p>
          {discount > 0 ? (
            <p className="text-xs text-muted-foreground line-through">
              {formatEuro(lineSubtotal(line))}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-xs"
          className="max-md:size-10"
          aria-label={`Un pezzo in meno di ${line.name}`}
          disabled={lockQty}
          onClick={() => setQty(line.productId, line.qty - 1)}
        >
          <Minus aria-hidden />
        </Button>
        <span
          className="w-7 text-center text-sm font-medium max-md:w-9 max-md:text-md"
          aria-label="Quantità"
        >
          {line.qty}
        </span>
        <Button
          variant="outline"
          size="icon-xs"
          className="max-md:size-10"
          aria-label={`Un pezzo in più di ${line.name}`}
          disabled={!canAddMore || lockQty}
          onClick={() => setQty(line.productId, line.qty + 1)}
        >
          <Plus aria-hidden />
        </Button>
        {/* Testo fisso (stato col colore e aria-pressed): la larghezza non cambia */}
        <Button
          variant="ghost"
          size="xs"
          className={cn(
            "ml-auto max-md:h-10 max-md:px-3",
            gift && "bg-salvia-chiara text-salvia-scura",
          )}
          aria-pressed={gift}
          aria-label={gift ? `Togli l'omaggio di ${line.name}` : `Regala ${line.name}`}
          title={gift ? "Togli l'omaggio" : "Rendi gratuito (omaggio)"}
          onClick={() => {
            setDiscount(line.productId, gift ? null : GIFT);
            setEditing(false);
          }}
        >
          <Gift aria-hidden />
          <span className="max-sm:sr-only">Omaggio</span>
        </Button>
        <Button
          variant="ghost"
          size="xs"
          className={cn("max-md:h-10 max-md:px-3", line.discount && !gift && "text-salvia-scura")}
          onClick={() => setEditing((v) => !v)}
          aria-expanded={editing}
        >
          <Percent aria-hidden />
          {line.discount && !gift ? "Modifica sconto" : "Sconto"}
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          className="max-md:size-10"
          aria-label={`Togli ${line.name} dal carrello`}
          disabled={lockQty}
          onClick={() => remove(line.productId)}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      {editing ? (
        <DiscountEditor
          line={line}
          onApply={(d) => {
            setDiscount(line.productId, d);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : null}
    </li>
  );
}

function DiscountEditor({
  line,
  onApply,
  onCancel,
}: {
  line: CartLine;
  onApply: (d: Discount | null) => void;
  onCancel: () => void;
}) {
  const [type, setType] = useState<Discount["type"]>(line.discount?.type ?? "percent");
  const [text, setText] = useState(
    line.discount
      ? line.discount.type === "percent"
        ? String(line.discount.percent)
        : centsToInput(line.discount.cents)
      : "",
  );
  const [error, setError] = useState<string | null>(null);

  function apply() {
    let d: Discount;
    if (type === "percent") {
      const n = Number(text.replace(",", ".").replace("%", "").trim());
      d = { type: "percent", percent: n };
    } else {
      const cents = parseEuroInput(text);
      if (cents === null) {
        setError("Importo non valido: usa per esempio 2,50.");
        return;
      }
      d = { type: "amount", cents };
    }
    const err = validateDiscount(d, line);
    if (err) {
      setError(err);
      return;
    }
    onApply(d);
  }

  return (
    <form
      className="flex flex-col gap-2 rounded-md bg-muted p-3"
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <div className="flex items-center gap-2">
        <Segmented
          label="Tipo di sconto"
          size="sm"
          value={type}
          onChange={(t) => {
            setType(t);
            setError(null);
          }}
          options={[
            { value: "percent", label: "%" },
            { value: "amount", label: "€" },
          ]}
        />
        <Input
          autoFocus
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          placeholder={type === "percent" ? "10" : "2,50"}
          aria-label={type === "percent" ? "Sconto in percentuale" : "Sconto in euro sulla riga"}
          aria-invalid={error ? true : undefined}
          className="flex-1 md:h-8"
        />
        <Button type="submit" size="sm">
          Applica
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {type === "percent"
          ? "Percentuale sul totale della riga."
          : "Importo tolto dal totale della riga."}
      </p>
      {error ? <p className="text-sm text-mattone">{error}</p> : null}
      <div className="flex gap-2">
        {line.discount ? (
          <Button type="button" variant="outline" size="sm" onClick={() => onApply(null)}>
            Togli sconto
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

/** Riquadro di pagamento sovrapposto: nascosto resta al suo posto ma non si tocca. */
function PaymentPanel({ visible, children }: { visible: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn("flex flex-col [&>*]:flex-1", !visible && "invisible")}
      inert={!visible}
      aria-hidden={!visible}
    >
      {children}
    </div>
  );
}

function CashBox({ total }: { total: number }) {
  const { cashReceivedCents, setCashReceived } = useCart();
  const [text, setText] = useState(cashReceivedCents ? centsToInput(cashReceivedCents) : "");
  const change = changeDue(total, cashReceivedCents);
  const short = cashReceivedCents !== null && cashReceivedCents < total;

  const pick = (cents: number) => {
    setCashReceived(cents);
    setText(centsToInput(cents));
  };

  const options = compactCashOptions(total);

  // Altezza fissa: due colonne (ricevuti | resto), poi i tagli rapidi su una griglia 3×2
  // con le righe sempre riservate, anche quando i tagli sono meno di sei
  return (
    <div className="flex flex-col gap-3 rounded-md bg-muted p-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="cash-received" className="text-xs font-medium text-muted-foreground">
            Ricevuti
          </label>
          <Input
            id="cash-received"
            inputMode="decimal"
            className="h-11 bg-white text-right text-lg font-semibold tabular-nums md:h-11 md:text-lg"
            value={text}
            placeholder={centsToInput(total)}
            aria-invalid={short ? true : undefined}
            aria-describedby="cash-change"
            onChange={(e) => {
              setText(e.target.value);
              setCashReceived(parseEuroInput(e.target.value));
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span
            className={cn("text-xs font-medium", short ? "text-mattone" : "text-muted-foreground")}
          >
            {short ? "Mancano" : "Resto da dare"}
          </span>
          <p
            id="cash-change"
            aria-live="polite"
            className={cn(
              "flex h-11 items-center justify-end rounded-md border px-3 text-lg font-semibold tabular-nums",
              short
                ? "border-mattone/40 bg-mattone-chiaro text-mattone"
                : change !== null
                  ? "border-salvia/60 bg-salvia-chiara text-salvia-scura"
                  : "border-linea bg-white text-muted-foreground",
            )}
          >
            {change !== null
              ? formatEuro(change)
              : short
                ? formatEuro(total - cashReceivedCents!)
                : "—"}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 grid-rows-[repeat(2,2.25rem)] gap-1.5 max-md:grid-rows-[repeat(2,2.75rem)]">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-full px-1"
          onClick={() => pick(total)}
        >
          Esatto
        </Button>
        {options.map((n) => (
          <Button
            key={n}
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              "h-full px-1 tabular-nums",
              cashReceivedCents === n && "border-salvia bg-salvia-chiara",
            )}
            onClick={() => pick(n)}
          >
            {/* cifre tonde: senza decimali */}
            {formatEuro(n).replace(",00", "")}
          </Button>
        ))}
      </div>
    </div>
  );
}

function SumupBox({ total }: { total: number }) {
  const { sumupConfirmed, setSumupConfirmed } = useCart();
  return (
    <div className="flex flex-col justify-between gap-2 rounded-md bg-muted p-2.5">
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Batti sul telefono, nell&apos;app SumUp
        </span>
        <span className="text-md font-semibold tabular-nums">{formatEuro(total)}</span>
      </p>
      <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm font-medium max-md:min-h-10">
        <input
          type="checkbox"
          checked={sumupConfirmed}
          onChange={(e) => setSumupConfirmed(e.target.checked)}
          className="size-4 accent-antracite max-md:size-5"
        />
        Pagamento riuscito su SumUp
      </label>
    </div>
  );
}

/** Vendita diretta con SumUp o PayPal: solo l'importo, nessuna conferma da spuntare. */
function DirectPaymentBox({ total, method }: { total: number; method: "SumUp" | "PayPal" }) {
  return (
    <div className="flex flex-col justify-center gap-1 rounded-md bg-muted p-2.5">
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground">Da incassare con {method}</span>
        <span className="text-md font-semibold tabular-nums">{formatEuro(total)}</span>
      </p>
      {method === "PayPal" ? <PaypalLink /> : null}
    </div>
  );
}

/** Link PayPal da mandare al cliente: si apre, si copia o (sul telefono) si condivide. */
function PaypalLink() {
  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ url: PAYPAL_LINK });
        return;
      } catch (e) {
        // Condivisione annullata: niente da fare
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(PAYPAL_LINK);
      toast.success("Link PayPal copiato");
    } catch {
      toast.error("Non riesco a copiarlo: tieni premuto sul link.");
    }
  };
  return (
    <div className="flex items-center justify-between gap-2">
      <a
        href={PAYPAL_LINK}
        target="_blank"
        rel="noreferrer"
        className="min-w-0 truncate text-sm underline underline-offset-2"
      >
        {PAYPAL_LINK.replace(/^https:\/\/(www\.)?/, "")}
      </a>
      <Button type="button" variant="outline" size="sm" className="max-md:h-10" onClick={share}>
        <Copy aria-hidden />
        Condividi
      </Button>
    </div>
  );
}

/** Vendita diretta: il cliente paga più avanti (es. bonifico o PayPal dopo la consegna). */
function PayLaterToggle({ disabled }: { disabled: boolean }) {
  const { payLater, setPayLater } = useCart();
  return (
    <label
      className={cn(
        "flex min-h-8 cursor-pointer items-center gap-2 text-sm font-medium max-md:min-h-10",
        disabled && "cursor-default text-muted-foreground",
      )}
    >
      <input
        type="checkbox"
        checked={payLater && !disabled}
        disabled={disabled}
        onChange={(e) => setPayLater(e.target.checked)}
        className="size-4 accent-antracite max-md:size-5"
      />
      Il cliente pagherà più avanti
    </label>
  );
}

/** Vendita diretta pagata più avanti: niente da incassare adesso. */
function PayLaterBox({ total, method }: { total: number; method: string }) {
  return (
    <div className="flex flex-col justify-center gap-1 rounded-md bg-ambra-chiara p-2.5">
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-ambra">Da incassare più avanti con {method}</span>
        <span className="text-md font-semibold tabular-nums">{formatEuro(total)}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        Quando arriva, confermalo nelle Statistiche con &ldquo;Pagamento ottenuto&rdquo;.
      </p>
      {method === "PayPal" ? <PaypalLink /> : null}
    </div>
  );
}

/** Vendita diretta: il giorno della vendita, oggi se non si cambia (es. una consegna di ieri). */
function SaleDate() {
  const { soldOn, setSoldOn } = useCart();
  const today = isoDateInRome();
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className="font-medium">Data della vendita</span>
      <Input
        type="date"
        value={soldOn || today}
        max={today}
        onChange={(e) => setSoldOn(e.target.value === today ? "" : e.target.value)}
        className="w-auto"
      />
    </label>
  );
}

/** Dati del cliente, facoltativi: con l'email il cliente entra in Brevo. */
function CustomerFields() {
  const { customerEmail, customerFirstName, customerLastName, setCustomerEmail, setCustomerName } =
    useCart();
  const [touched, setTouched] = useState(false);
  const invalid = customerEmail.trim() !== "" && !isValidEmail(customerEmail);

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm">
        <span className="font-medium">Cliente</span>{" "}
        <span className="text-muted-foreground">facoltativo</span>
      </legend>
      <div className="grid grid-cols-2 gap-1.5">
        <Input
          value={customerFirstName}
          placeholder="Nome"
          aria-label="Nome del cliente"
          autoComplete="off"
          maxLength={60}
          onChange={(e) => setCustomerName(e.target.value, customerLastName)}
        />
        <Input
          value={customerLastName}
          placeholder="Cognome"
          aria-label="Cognome del cliente"
          autoComplete="off"
          maxLength={60}
          onChange={(e) => setCustomerName(customerFirstName, e.target.value)}
        />
      </div>
      <Input
        id="customer-email"
        type="email"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={customerEmail}
        placeholder="Email"
        aria-label="Email cliente"
        aria-invalid={invalid && touched ? true : undefined}
        aria-describedby="customer-email-hint"
        onChange={(e) => setCustomerEmail(e.target.value)}
        onBlur={() => setTouched(true)}
      />
      <p
        id="customer-email-hint"
        className={cn("text-xs", invalid && touched ? "text-mattone" : "text-muted-foreground")}
      >
        {invalid && touched
          ? "Indirizzo non valido: correggilo o lascialo vuoto."
          : "Con l'email il cliente viene aggiunto a Brevo."}
      </p>
    </fieldset>
  );
}
