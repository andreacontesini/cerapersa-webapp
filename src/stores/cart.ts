import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CartLine, Discount, LineCategory, PaymentMethod } from "@/lib/cart";
import { DIRECT_EVENT_ID } from "@/lib/direct-sales";

/** Prenotazione aperta nel carrello: modifica dei pezzi o ritiro (vendita diretta). */
export interface CartReservation {
  id: string;
  number: number;
  mode: "edit" | "pickup";
  /** Pezzi prenotati per prodotto: sono già fuori dalla giacenza, la cassa li conta disponibili */
  originalQty: Record<number, number>;
}

/** Dati della prenotazione (nuova o in modifica). */
export interface ReservationDetails {
  customerName: string;
  note: string;
  pickupOn: string;
}

interface CartState {
  /** Evento a cui appartiene il carrello: se cambia, il carrello si svuota */
  eventId: string | null;
  lines: CartLine[];
  payment: PaymentMethod | null;
  cashReceivedCents: number | null;
  /** Pagamento SumUp o PayPal confermato a mano */
  sumupConfirmed: boolean;
  /** Vendita diretta: giorno della vendita (AAAA-MM-GG); vuoto = oggi */
  soldOn: string;
  /** Vendita diretta: il cliente pagherà più avanti */
  payLater: boolean;
  /** Email del cliente (facoltativa), per agganciare la vendita su WooCommerce */
  customerEmail: string;
  customerFirstName: string;
  customerLastName: string;
  /** Id della vendita in corso: lo stesso a ogni nuovo tentativo, nuovo dopo una vendita riuscita */
  saleId: string | null;
  /** Prenotazione in modifica o da ritirare (null = vendita o nuova prenotazione) */
  reservation: CartReservation | null;
  reservationDetails: ReservationDetails;

  bindEvent: (eventId: string) => void;
  add: (p: { id: number; name: string; priceCents: number }) => void;
  /** Vendita diretta: prodotto personalizzato (titolo e prezzo liberi, senza giacenza) */
  addCustom: (p: { name: string; priceCents: number; category: LineCategory }) => void;
  setQty: (productId: number, qty: number) => void;
  remove: (productId: number) => void;
  setDiscount: (productId: number, discount: Discount | null) => void;
  replaceLines: (lines: CartLine[]) => void;
  setPayment: (payment: PaymentMethod) => void;
  setCashReceived: (cents: number | null) => void;
  setSumupConfirmed: (ok: boolean) => void;
  setSoldOn: (day: string) => void;
  setPayLater: (later: boolean) => void;
  setCustomerEmail: (email: string) => void;
  setCustomerName: (first: string, last: string) => void;
  ensureSaleId: () => string;
  setReservationDetails: (d: Partial<ReservationDetails>) => void;
  /** Carica una prenotazione nel carrello (il carrello di prima si perde) */
  loadReservation: (r: CartReservation & { lines: CartLine[] } & ReservationDetails) => void;
  clear: () => void;
}

const empty = {
  lines: [] as CartLine[],
  payment: null,
  cashReceivedCents: null,
  sumupConfirmed: false,
  soldOn: "",
  payLater: false,
  customerEmail: "",
  customerFirstName: "",
  customerLastName: "",
  saleId: null as string | null,
  reservation: null as CartReservation | null,
  reservationDetails: { customerName: "", note: "", pickupOn: "" } as ReservationDetails,
};

/** Ogni modifica alle righe cambia il totale: la conferma SumUp va rifatta. */
const withLines = (lines: CartLine[]) => ({ lines, sumupConfirmed: false });

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      eventId: null,
      ...empty,

      bindEvent: (eventId) => {
        if (get().eventId !== eventId) set({ eventId, ...empty });
      },
      add: (p) => {
        const lines = get().lines;
        const existing = lines.find((l) => l.productId === p.id);
        set(
          withLines(
            existing
              ? lines.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + 1 } : l))
              : [
                  ...lines,
                  {
                    productId: p.id,
                    name: p.name,
                    unitPriceCents: p.priceCents,
                    qty: 1,
                    discount: null,
                  },
                ],
          ),
        );
      },
      addCustom: ({ name, priceCents, category }) =>
        set(
          withLines([
            ...get().lines,
            {
              // id negativo: non è un prodotto di WooCommerce (vedi customSaleProducts)
              productId: -(1 + Math.floor(Math.random() * 1_000_000_000)),
              name,
              unitPriceCents: priceCents,
              qty: 1,
              discount: null,
              category,
            },
          ]),
        ),
      setQty: (productId, qty) =>
        set(
          withLines(
            qty <= 0
              ? get().lines.filter((l) => l.productId !== productId)
              : get().lines.map((l) => (l.productId === productId ? { ...l, qty } : l)),
          ),
        ),
      remove: (productId) => set(withLines(get().lines.filter((l) => l.productId !== productId))),
      setDiscount: (productId, discount) =>
        set(
          withLines(get().lines.map((l) => (l.productId === productId ? { ...l, discount } : l))),
        ),
      replaceLines: (lines) => set(withLines(lines)),
      setPayment: (payment) => set({ payment, sumupConfirmed: false }),
      setCashReceived: (cashReceivedCents) => set({ cashReceivedCents }),
      setSumupConfirmed: (sumupConfirmed) => set({ sumupConfirmed }),
      setSoldOn: (soldOn) => set({ soldOn }),
      setPayLater: (payLater) => set({ payLater }),
      setCustomerEmail: (customerEmail) => set({ customerEmail }),
      setCustomerName: (customerFirstName, customerLastName) =>
        set({ customerFirstName, customerLastName }),
      ensureSaleId: () => {
        const current = get().saleId;
        if (current) return current;
        const saleId = crypto.randomUUID();
        set({ saleId });
        return saleId;
      },
      setReservationDetails: (d) =>
        set({ reservationDetails: { ...get().reservationDetails, ...d } }),
      loadReservation: ({ lines, customerName, note, pickupOn, ...reservation }) => {
        // Ritiro: il nome del cliente passa nei dati della vendita
        const [first = "", ...rest] = customerName.trim().split(/\s+/);
        set({
          ...empty,
          // Prenotazioni solo a mercatino spento: il carrello è quello della vendita diretta
          eventId: DIRECT_EVENT_ID,
          lines,
          reservation,
          reservationDetails: { customerName, note, pickupOn },
          ...(reservation.mode === "pickup"
            ? { customerFirstName: first, customerLastName: rest.join(" ") }
            : {}),
        });
      },
      clear: () => set(empty),
    }),
    {
      name: "cp-cart",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Ripristino manuale dopo il montaggio: evita differenze tra HTML del server e browser
      skipHydration: true,
      partialize: (s) => ({
        eventId: s.eventId,
        lines: s.lines,
        payment: s.payment,
        cashReceivedCents: s.cashReceivedCents,
        soldOn: s.soldOn,
        payLater: s.payLater,
        customerEmail: s.customerEmail,
        customerFirstName: s.customerFirstName,
        customerLastName: s.customerLastName,
        saleId: s.saleId,
        reservation: s.reservation,
        reservationDetails: s.reservationDetails,
      }),
    },
  ),
);
