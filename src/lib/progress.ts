/** Durate tipiche misurate online (ms): servono a stimare il tempo che manca. */
export const EXPECTED_MS = {
  sale: 3500,
  cancelSale: 3500,
  changePayment: 2000,
  load: 2500,
  closeEvent: 4500,
  saveEvent: 3000,
  /** Attivazione + prova generale */
  activateEvent: 6000,
  deactivateEvent: 3000,
  preflight: 3000,
  deleteEvent: 2000,
  expense: 1500,
  alert: 1500,
  /** Ordini di tutti gli anni da WooCommerce (Statistiche) */
  onlineStats: 4000,
} as const;

const seconds = (ms: number) =>
  (ms / 1000).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export interface ProgressState {
  /** "2,3 s" */
  elapsed: string;
  /** "circa 1 s alla fine" oppure "quasi fatto…" */
  remaining: string;
  /** Avanzamento stimato 0–1 (non arriva mai a 1 finché l'operazione non finisce) */
  ratio: number;
}

/** Testo e avanzamento del timer di un'operazione in corso. */
export function progressState(elapsedMs: number, expectedMs: number): ProgressState {
  const left = expectedMs - elapsedMs;
  const remaining = left >= 1000 ? `circa ${Math.round(left / 1000)} s alla fine` : "quasi fatto…";
  // Oltre la stima la barra rallenta senza mai riempirsi
  const ratio =
    elapsedMs <= expectedMs
      ? (0.9 * elapsedMs) / expectedMs
      : 0.9 + 0.09 * (1 - Math.exp(-(elapsedMs - expectedMs) / expectedMs));
  return { elapsed: `${seconds(Math.max(0, elapsedMs))} s`, remaining, ratio: Math.max(0, ratio) };
}
