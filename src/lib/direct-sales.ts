import type { PosProduct } from "./catalog";
import { isoDateInRome } from "./time";

/**
 * Vendite dirette (Step 33): fuori da mercatini e sito (amici, consegne a mano), fatte in cassa
 * solo a mercatino spento. Stanno nella tabella sales con channel 'diretta' e un evento fisso
 * che non esiste nella tabella events: non diventano mai mercatini.
 */
export const DIRECT_EVENT_ID = "diretta";
export const DIRECT_EVENT_NAME = "Vendita diretta";

export type SaleChannel = "mercatino" | "diretta";
export type PaymentMethod = "contanti" | "sumup" | "paypal";

/** Pagamenti accettati per canale: al mercatino contanti e SumUp, nelle vendite dirette anche PayPal. */
export const CHANNEL_PAYMENTS: Record<SaleChannel, readonly PaymentMethod[]> = {
  mercatino: ["contanti", "sumup"],
  diretta: ["contanti", "sumup", "paypal"],
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  contanti: "Contanti",
  sumup: "SumUp",
  paypal: "PayPal",
};

/** Link PayPal di Cerapersa da mandare al cliente (vendita diretta con PayPal). */
export const PAYPAL_LINK = "https://www.paypal.biz/CerapersaBrand";

/** Quanto indietro si può registrare una vendita diretta. */
export const MAX_DIRECT_SALE_AGE_DAYS = 366;

/**
 * Momento della vendita diretta. Vuoto o oggi: adesso. Un giorno passato: le 12 di quel giorno
 * (basta il giorno; a mezzogiorno UTC è lo stesso giorno anche a Roma). Futuro o troppo vecchio:
 * errore.
 */
export function directSaleTime(
  soldOn: string | undefined,
  now: Date = new Date(),
): { ok: true; createdAt: string } | { ok: false; error: string } {
  const today = isoDateInRome(now);
  if (!soldOn || soldOn === today) return { ok: true, createdAt: now.toISOString() };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(soldOn) || Number.isNaN(Date.parse(`${soldOn}T12:00:00Z`))) {
    return { ok: false, error: "Data della vendita non valida." };
  }
  if (soldOn > today) return { ok: false, error: "La data della vendita non può essere futura." };
  const ageDays =
    (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${soldOn}T12:00:00Z`)) / 86_400_000;
  if (ageDays > MAX_DIRECT_SALE_AGE_DAYS) {
    return { ok: false, error: "Si possono registrare vendite fino a un anno fa." };
  }
  return { ok: true, createdAt: `${soldOn}T12:00:00.000Z` };
}

/** Nome più lungo accettato per un prodotto personalizzato. */
export const CUSTOM_NAME_MAX = 80;

/**
 * Prodotti personalizzati della vendita diretta (id negativo): titolo e prezzo li decide la cassa,
 * niente giacenza (es. candele appena fatte, non ancora sul sito). Diventano prodotti della
 * vendita costruiti dalle righe stesse, così il controllo della vendita resta lo stesso.
 */
export function customSaleProducts(
  lines: { productId: number; name: string; unitPriceCents: number }[],
): { products: PosProduct[]; errors: string[] } {
  const products: PosProduct[] = [];
  const errors: string[] = [];
  for (const l of lines) {
    if (l.productId >= 0) continue;
    const name = l.name.trim();
    if (!name) {
      errors.push("Un prodotto personalizzato non ha il nome.");
      continue;
    }
    products.push({
      id: l.productId,
      name,
      categories: [],
      priceCents: l.unitPriceCents,
      regularPriceCents: l.unitPriceCents,
      onSale: false,
      imageUrl: null,
      manageStock: false,
      stockTotal: null,
      eventStock: null,
      homeStock: null,
      stockMismatch: false,
      isTestProduct: false,
      eventOnly: true,
    });
  }
  return { products, errors };
}
