import type { PaymentMethod } from "./direct-sales";

/**
 * Logica pura del carrello: tutti gli importi in centesimi interi.
 */

export type Discount = { type: "amount"; cents: number } | { type: "percent"; percent: number };

export interface CartLine {
  productId: number;
  name: string;
  /** Prezzo unitario al momento dell'aggiunta, in centesimi */
  unitPriceCents: number;
  qty: number;
  discount: Discount | null;
  /** Solo prodotti personalizzati: categoria per le statistiche */
  category?: LineCategory;
}

/** Categorie delle statistiche, scelte in cassa per i prodotti personalizzati. */
export const LINE_CATEGORIES = ["candele", "spray", "altro"] as const;
export type LineCategory = (typeof LINE_CATEGORIES)[number];

export type { PaymentMethod };

/** Omaggio: la riga regalata è uno sconto del 100% (scala comunque giacenza e carico). */
export const GIFT: Discount = { type: "percent", percent: 100 };

export const isGift = (d: Discount | null | undefined): boolean =>
  d?.type === "percent" && d.percent === 100;

/** Totale riga prima dello sconto. */
export const lineSubtotal = (l: Pick<CartLine, "unitPriceCents" | "qty">): number =>
  l.unitPriceCents * l.qty;

/**
 * Sconto della riga in centesimi: mai negativo e mai oltre il totale della riga.
 * La percentuale si arrotonda al centesimo (metà per eccesso).
 */
export function lineDiscountCents(
  l: Pick<CartLine, "unitPriceCents" | "qty" | "discount">,
): number {
  const subtotal = lineSubtotal(l);
  const d = l.discount;
  if (!d) return 0;
  const raw =
    d.type === "amount"
      ? d.cents
      : Math.round((subtotal * Math.min(Math.max(d.percent, 0), 100)) / 100);
  return Math.min(Math.max(0, Math.trunc(raw)), subtotal);
}

/** Totale riga dopo lo sconto. */
export const lineTotal = (l: Pick<CartLine, "unitPriceCents" | "qty" | "discount">): number =>
  lineSubtotal(l) - lineDiscountCents(l);

export interface CartTotals {
  subtotal: number;
  discount: number;
  total: number;
  pieces: number;
}

export function cartTotals(lines: CartLine[]): CartTotals {
  let subtotal = 0;
  let discount = 0;
  let pieces = 0;
  for (const l of lines) {
    subtotal += lineSubtotal(l);
    discount += lineDiscountCents(l);
    pieces += l.qty;
  }
  return { subtotal, discount, total: subtotal - discount, pieces };
}

/** Validazione di uno sconto inserito in cassa. Restituisce un messaggio d'errore o null. */
export function validateDiscount(
  d: Discount,
  line: Pick<CartLine, "unitPriceCents" | "qty">,
): string | null {
  if (d.type === "percent") {
    if (!Number.isInteger(d.percent) || d.percent < 1 || d.percent > 100) {
      return "La percentuale deve essere un numero intero tra 1 e 100.";
    }
    return null;
  }
  if (!Number.isInteger(d.cents) || d.cents <= 0) return "Inserisci un importo maggiore di zero.";
  if (d.cents > lineSubtotal(line)) return "Lo sconto non può superare il totale della riga.";
  return null;
}

/** Resto da dare (null se i contanti ricevuti non bastano o non sono indicati). */
export function changeDue(totalCents: number, receivedCents: number | null): number | null {
  if (receivedCents === null || receivedCents < totalCents) return null;
  return receivedCents - totalCents;
}

/** Tagli interi proposti per i contanti: 20, 30, 40 … 100 €. */
const QUICK_CASH_CUTS = [2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000];

/**
 * Cifre che il cliente potrebbe dare: i tagli interi da 20 a 100 € maggiori del totale.
 * Per gli altri importi c'è il pulsante "Esatto" o il campo libero.
 */
export function quickCashOptions(totalCents: number): number[] {
  return QUICK_CASH_CUTS.filter((c) => c > totalCents);
}

/**
 * Versione compatta per una sola riga: al massimo `max` cifre, le tre più vicine al totale
 * più 50 e 100 € (le banconote che i clienti danno più spesso), in ordine crescente.
 */
export function compactCashOptions(totalCents: number, max = 5): number[] {
  const all = quickCashOptions(totalCents);
  if (all.length <= max) return all;
  const pick = all.slice(0, 3);
  for (const note of [5000, 10000]) if (all.includes(note) && !pick.includes(note)) pick.push(note);
  for (const c of all) if (pick.length < max && !pick.includes(c)) pick.push(c);
  return pick.slice(0, max).sort((a, b) => a - b);
}

/**
 * Quanti pezzi si possono ancora aggiungere: null = senza limite (prodotto sempre disponibile).
 */
export function remainingToAdd(eventStock: number | null, inCart: number): number | null {
  if (eventStock === null) return null;
  return Math.max(0, eventStock - inCart);
}

/**
 * Allinea il carrello alle giacenze aggiornate: riduce le quantità che superano i pezzi al banco
 * e toglie i prodotti non più in cassa. Restituisce le righe e i nomi dei prodotti modificati.
 */
export function reconcileCart(
  lines: CartLine[],
  stock: Map<number, number | null>,
): { lines: CartLine[]; changed: string[] } {
  const changed: string[] = [];
  const next: CartLine[] = [];
  for (const l of lines) {
    if (!stock.has(l.productId)) {
      changed.push(l.name);
      continue;
    }
    const s = stock.get(l.productId) ?? null;
    if (s !== null && l.qty > s) {
      changed.push(l.name);
      if (s > 0) next.push({ ...l, qty: s });
      continue;
    }
    next.push(l);
  }
  return { lines: next, changed };
}

/** Email del cliente normalizzata (spazi tolti, minuscole). */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/** Controllo pratico del formato email (la verifica vera la fa WooCommerce). */
export function isValidEmail(email: string): boolean {
  const e = normalizeEmail(email);
  return e.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(e);
}

/** Si può confermare la vendita? Restituisce il motivo se no. */
export function checkoutBlocker(opts: {
  lines: CartLine[];
  payment: PaymentMethod | null;
  cashReceivedCents: number | null;
  /** Pagamento SumUp confermato a mano (non si vede dalla cassa) */
  sumupConfirmed: boolean;
  online: boolean;
  /** Vendita diretta: SumUp e PayPal senza conferma */
  direct?: boolean;
  /** Email del cliente: facoltativa, ma se c'è deve essere valida */
  customerEmail?: string;
  /** Vendita diretta pagata più avanti: niente contanti da controllare adesso */
  payLater?: boolean;
}): string | null {
  const { total } = cartTotals(opts.lines);
  if (opts.lines.length === 0) return "Il carrello è vuoto.";
  if (!opts.online) return "Senza connessione non si possono registrare vendite.";
  if (opts.customerEmail && opts.customerEmail.trim() && !isValidEmail(opts.customerEmail)) {
    return "L'email del cliente non è valida: correggila o lasciala vuota.";
  }
  // Solo omaggi: niente da incassare, il metodo di pagamento non serve
  if (total === 0) return null;
  if (!opts.payment) return "Scegli il metodo di pagamento.";
  if (opts.direct && opts.payLater) return null;
  if (
    opts.payment === "contanti" &&
    opts.cashReceivedCents !== null &&
    opts.cashReceivedCents < total
  ) {
    return "I contanti ricevuti non bastano.";
  }
  if (!opts.direct && opts.payment === "sumup" && !opts.sumupConfirmed) {
    return "Conferma che il pagamento su SumUp è riuscito.";
  }
  return null;
}
