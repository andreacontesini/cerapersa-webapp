/**
 * Importi sempre in **centesimi interi**: mai calcoli con numeri decimali.
 * WooCommerce usa stringhe decimali ("18", "18.5", "18.50").
 */
export function priceToCents(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const v = value.trim();
  if (v === "") return null;
  const m = /^(-)?(\d+)(?:\.(\d{1,2})\d*)?$/.exec(v);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return m[1] ? -cents : cents;
}

/** Centesimi → stringa per WooCommerce: 1850 → "18.50" */
export function centsToWoo(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
/** Centesimi → "18,50 €" */
export const formatEuro = (cents: number): string => eur.format(cents / 100);

/**
 * Importo digitato in cassa ("2,50", "2.5", "20", "€ 3") → centesimi.
 * null se vuoto o non valido. Massimo due decimali.
 */
export function parseEuroInput(text: string): number | null {
  const v = text.replace(/€/g, "").replace(/\s/g, "").replace(",", ".");
  if (v === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  return priceToCents(v);
}

/** Centesimi → testo modificabile in un campo: 250 → "2,50" */
export const centsToInput = (cents: number): string => (cents / 100).toFixed(2).replace(".", ",");
