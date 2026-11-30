/** Errore di comunicazione con WooCommerce, con messaggio leggibile in italiano. */
export class WooError extends Error {
  override name = "WooError";
  constructor(
    message: string,
    /** Codice HTTP (0 = errore di rete o timeout) */
    readonly status: number,
    /** Codice di errore restituito da WooCommerce, se presente */
    readonly code?: string,
  ) {
    super(message);
  }

  /** Vale la pena ritentare? (rete, timeout, sovraccarico, errori del server) */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

/** Scrittura bloccata dalla protezione del sito live (WOO_WRITE_ALLOWLIST). */
export class WooWriteBlockedError extends Error {
  override name = "WooWriteBlockedError";
  constructor(readonly blockedIds: number[]) {
    super(
      `Scrittura bloccata dalla protezione del sito live: i prodotti ${blockedIds
        .map((id) => `#${id}`)
        .join(", ")} non sono in WOO_WRITE_ALLOWLIST.`,
    );
  }
}

export function describeHttpError(status: number, wooMessage?: string): string {
  const detail = wooMessage ? ` (${wooMessage})` : "";
  if (status === 401 || status === 403)
    return `Chiavi WooCommerce non valide o senza permessi${detail}`;
  if (status === 404) return `Risorsa non trovata su WooCommerce${detail}`;
  if (status === 429) return `WooCommerce sta limitando le richieste, riprova tra poco${detail}`;
  if (status >= 500) return `WooCommerce non risponde correttamente (errore ${status})${detail}`;
  return `Richiesta rifiutata da WooCommerce (errore ${status})${detail}`;
}
