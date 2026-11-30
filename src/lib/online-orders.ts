/**
 * Ordini online durante un evento: logica pura (nessuna chiamata di rete).
 */

/** Stati in cui WooCommerce ha già scalato la giacenza: l'ordine va considerato. */
export const STOCK_REDUCED_STATUSES = new Set(["processing", "on-hold", "completed"]);
/** Stati in cui l'ordine non vale più: i pezzi presi dal banco tornano al banco. */
export const REVERT_STATUSES = new Set(["cancelled", "refunded", "failed"]);

const enc = new TextEncoder();

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(b64.trim());
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/**
 * Firma dei webhook WooCommerce: base64(HMAC-SHA256(corpo, segreto)) nell'intestazione
 * X-WC-Webhook-Signature. Confronto in tempo costante (crypto.subtle.verify).
 */
export async function verifyWebhookSignature(
  body: string,
  signature: string | null,
  secret: string,
): Promise<boolean> {
  if (!signature) return false;
  const sig = b64ToBytes(signature);
  if (!sig) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, sig, enc.encode(body));
}

/**
 * Quanti pezzi di un ordine online vanno presi dal banco.
 * WooCommerce ha già scalato la giacenza totale quando arriva l'ordine, quindi:
 * pezzi a casa prima dell'ordine = totale attuale + quantità ordinata − pezzi al banco.
 * Se non bastano, la differenza viene dal banco (mai più dei pezzi al banco).
 */
export function takeFromEvent(opts: {
  orderedQty: number;
  totalAfter: number;
  eventStock: number;
}): number {
  const { orderedQty, totalAfter, eventStock } = opts;
  if (orderedQty <= 0 || eventStock <= 0) return 0;
  const homeBefore = Math.max(0, totalAfter + orderedQty - eventStock);
  return Math.min(eventStock, Math.max(0, orderedQty - homeBefore));
}

/** Nome del cliente per l'avviso: "Giulia R." */
export function shortCustomerName(first?: string, last?: string): string | null {
  const f = (first ?? "").trim();
  const l = (last ?? "").trim();
  if (!f && !l) return null;
  return l ? `${f} ${l[0].toUpperCase()}.`.trim() : f;
}
