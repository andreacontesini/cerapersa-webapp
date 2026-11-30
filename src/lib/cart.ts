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
}

export type PaymentMethod = "contanti" | "sumup";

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

/** Importo massimo proposto tra le cifre rapide dei contanti. */
const QUICK_CASH_MAX = 10000;

/**
 * Cifre che il cliente potrebbe dare, oltre all'importo esatto: arrotondamenti
 * all'euro, ai 5 e ai 10 euro superiori e banconote da 20, 50 e 100. Solo importi
 * maggiori del totale e fino a 100 €, senza doppioni, in ordine crescente.
 */
export function quickCashOptions(totalCents: number): number[] {
  const ceilTo = (step: number) => Math.ceil(totalCents / step) * step;
  const candidates = [ceilTo(100), ceilTo(500), ceilTo(1000), 2000, 5000, 10000];
  return [...new Set(candidates)]
    .filter((c) => c > totalCents && c <= QUICK_CASH_MAX)
    .sort((x, y) => x - y)
    .slice(0, 5);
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

/** Si può confermare la vendita? Restituisce il motivo se no. */
export function checkoutBlocker(opts: {
  lines: CartLine[];
  payment: PaymentMethod | null;
  cashReceivedCents: number | null;
  sumupConfirmed: boolean;
  online: boolean;
}): string | null {
  const { total } = cartTotals(opts.lines);
  if (opts.lines.length === 0) return "Il carrello è vuoto.";
  if (!opts.online) return "Senza connessione non si possono registrare vendite.";
  if (!opts.payment) return "Scegli il metodo di pagamento.";
  if (
    opts.payment === "contanti" &&
    opts.cashReceivedCents !== null &&
    opts.cashReceivedCents < total
  ) {
    return "I contanti ricevuti non bastano.";
  }
  if (opts.payment === "sumup" && !opts.sumupConfirmed) {
    return "Conferma che il pagamento su SumUp è riuscito.";
  }
  return null;
}
