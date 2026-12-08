import type { D1Database } from "./db/d1";

/**
 * Un'operazione sulle giacenze alla volta.
 *
 * Vendite, annullamenti, carico, chiusura dell'evento e ordini online scrivono valori assoluti
 * (giacenza WooCommerce e pezzi al banco): due operazioni sullo stesso prodotto a pochi secondi
 * di distanza potrebbero sovrascriversi. Ognuna prende quindi il blocco "stock" su D1 prima di
 * leggere e lo rilascia alla fine, anche in caso di errore. Chi lo trova occupato riceve
 * StockBusyError (la cassa mostra l'avviso e riprova da sola).
 */

export type LockOperation = "sale" | "cancel" | "load" | "close" | "online" | "reservation";

/**
 * Scadenza: se un'operazione si interrompe (dispositivo spento, rete persa) il blocco si
 * libera da solo. Più lunga del caso peggiore di una vendita (WooCommerce lento con nuovi
 * tentativi), più corta dell'attesa che si può chiedere al banco.
 */
export const LOCK_TTL_MS = 45_000;
const LOCK_NAME = "stock";
const POLL_MS = 300;

const OPERATION_TEXT: Record<LockOperation, string> = {
  sale: "registrando una vendita",
  cancel: "annullando una vendita",
  load: "salvando il carico",
  close: "chiudendo l'evento",
  online: "registrando un ordine online",
  reservation: "salvando una prenotazione",
};

export class StockBusyError extends Error {
  override name = "StockBusyError";
  constructor(
    readonly by: string | null,
    readonly operation: LockOperation,
  ) {
    super(busyMessage(by, operation));
  }
}

/** "Andrea sta registrando una vendita" */
export function busyMessage(by: string | null, operation: LockOperation) {
  const who = operation === "online" ? "La cassa" : (by ?? "L'altro dispositivo");
  return `${who} sta ${OPERATION_TEXT[operation]}`;
}

export interface LockOwner {
  userName: string | null;
  operation: LockOperation;
}

type Attempt =
  { ok: true; token: string } | { ok: false; by: string | null; operation: LockOperation };

/** Un tentativo: preso solo se libero o scaduto (istruzione atomica). */
export async function tryAcquire(
  db: D1Database,
  owner: LockOwner,
  nowMs = Date.now(),
): Promise<Attempt> {
  const token = crypto.randomUUID();
  const row = await db
    .prepare(
      `INSERT INTO locks (name, token, user_name, operation, acquired_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET token = excluded.token, user_name = excluded.user_name,
         operation = excluded.operation, acquired_at = excluded.acquired_at,
         expires_at = excluded.expires_at
       WHERE locks.expires_at <= ?
       RETURNING token`,
    )
    .bind(LOCK_NAME, token, owner.userName, owner.operation, nowMs, nowMs + LOCK_TTL_MS, nowMs)
    .first<{ token: string }>();
  if (row?.token === token) return { ok: true, token };
  const holder = await db
    .prepare("SELECT user_name, operation FROM locks WHERE name = ?")
    .bind(LOCK_NAME)
    .first<{ user_name: string | null; operation: LockOperation }>();
  return { ok: false, by: holder?.user_name ?? null, operation: holder?.operation ?? "sale" };
}

/** Rilascia solo se è ancora nostro (se è scaduto e un altro l'ha preso, non si tocca). */
export async function release(db: D1Database, token: string) {
  await db.prepare("DELETE FROM locks WHERE name = ? AND token = ?").bind(LOCK_NAME, token).run();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Esegue `fn` tenendo il blocco. Con `waitMs` aspetta che si liberi (ordini online, in
 * background); senza, se è occupato lancia subito StockBusyError (la cassa riprova da sola).
 */
export async function withStockLock<T>(
  db: D1Database,
  owner: LockOwner,
  fn: () => Promise<T>,
  opts: { waitMs?: number } = {},
): Promise<T> {
  const deadline = Date.now() + (opts.waitMs ?? 0);
  let attempt = await tryAcquire(db, owner);
  while (!attempt.ok && Date.now() < deadline) {
    await sleep(POLL_MS);
    attempt = await tryAcquire(db, owner);
  }
  if (!attempt.ok) throw new StockBusyError(attempt.by, attempt.operation);
  try {
    return await fn();
  } finally {
    await release(db, attempt.token).catch((e) => console.error("Blocco non rilasciato", e));
  }
}
