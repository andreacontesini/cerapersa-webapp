"use client";

import { toast } from "sonner";

/** Quanto si continua a riprovare prima di lasciare la scelta all'operatore. */
export const BUSY_RETRY_MS = 20_000;
const RETRY_EVERY_MS = 1_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type MaybeBusy = { busy?: true; error?: string };
const isBusy = (r: unknown): r is MaybeBusy & { busy: true } =>
  typeof r === "object" && r !== null && (r as MaybeBusy).busy === true;

/**
 * Operazioni sulle giacenze (vendita, annullamento, carico, chiusura): se l'altro dispositivo
 * ne sta facendo una, il server risponde `busy`. Qui si mostra l'avviso ("Andrea sta registrando
 * una vendita…") e si riprova da soli ogni secondo, fino a 20 s; poi l'errore torna a chi chiama
 * (il carrello e i dati restano intatti, si può riprovare).
 */
export async function retryWhileBusy<T>(
  run: () => Promise<T>,
  maxMs: number = BUSY_RETRY_MS,
): Promise<T> {
  const start = Date.now();
  let id: string | number | undefined;
  try {
    for (;;) {
      const res = await run();
      if (!isBusy(res)) return res;
      if (Date.now() - start >= maxMs) {
        return {
          ...res,
          error: `${res.error}: la cassa è ancora occupata. Riprova tra qualche secondo.`,
        } as T;
      }
      id = toast.loading(`${res.error}…`, {
        id,
        description: "Attendi qualche secondo: riprovo da solo appena ha finito.",
        duration: Infinity,
      });
      await sleep(RETRY_EVERY_MS);
    }
  } finally {
    if (id !== undefined) toast.dismiss(id);
  }
}
