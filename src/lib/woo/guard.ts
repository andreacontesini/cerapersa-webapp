import { WooWriteBlockedError } from "./errors";

/**
 * Protezione del sito live: se l'allowlist non è vuota ("modalità test"),
 * si possono modificare solo i prodotti elencati. Con allowlist vuota (produzione) tutto è permesso.
 */
export function assertWriteAllowed(productIds: readonly number[], allowlist: readonly number[]) {
  if (allowlist.length === 0) return;
  const allowed = new Set(allowlist);
  const blocked = [...new Set(productIds)].filter((id) => !allowed.has(id));
  if (blocked.length > 0) throw new WooWriteBlockedError(blocked);
}

/** Modalità test: attiva quando WOO_WRITE_ALLOWLIST contiene almeno un id. */
export const isTestMode = (allowlist: readonly number[]) => allowlist.length > 0;
