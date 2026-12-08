"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { patchCatalogStock } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { EnvError, getWooEnv } from "@/lib/env";
import { editReservationSchema, newReservationSchema } from "@/lib/reservations";
import {
  cancelReservation,
  createReservation,
  planToCatalog,
  ReservationError,
  updateReservation,
} from "@/lib/reservations-service";
import type { StockPlan } from "@/lib/sale";
import { StockBusyError, withStockLock } from "@/lib/stock-lock";
import { systemLog } from "@/lib/system-log";
import { WooError, WooWriteBlockedError } from "@/lib/woo/errors";

export type ReservationResult =
  | { ok: true; number: number }
  /** busy: un'altra operazione sulle giacenze è in corso (la cassa riprova da sola) */
  | { ok: false; error: string; busy?: true };

const NOT_LOGGED = { ok: false, error: "Sessione scaduta: accedi di nuovo." } as const;

async function run(
  what: string,
  fn: (
    db: ReturnType<typeof getDb>,
    userId: number,
  ) => Promise<{ number: number; plan: StockPlan }>,
): Promise<ReservationResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  try {
    const db = getDb();
    const res = await withStockLock(
      db,
      { userName: me.display_name, operation: "reservation" },
      () => fn(db, me.id),
    );
    await patchCatalogStock(planToCatalog(res.plan), db).catch((e) =>
      console.error("Aggiornamento copia catalogo", e),
    );
    refresh();
    return { ok: true, number: res.number };
  } catch (e) {
    if (e instanceof StockBusyError) return { ok: false, error: e.message, busy: true };
    if (e instanceof WooWriteBlockedError) {
      return { ok: false, error: "Modalità test: si possono prenotare solo i prodotti di test." };
    }
    if (e instanceof WooError || e instanceof EnvError) {
      await systemLog(getDb(), {
        level: "warn",
        source: "cassa",
        message: `${what} non riuscita: ${e.message}`,
      });
      return { ok: false, error: e.message };
    }
    if (e instanceof ReservationError) return { ok: false, error: e.message };
    await systemLog(getDb(), {
      level: "error",
      source: "cassa",
      message: `${what} non riuscita: errore imprevisto`,
      detail: e,
    });
    return { ok: false, error: `Errore imprevisto: ${what.toLowerCase()} non riuscita.` };
  }
}

export async function createReservationAction(input: unknown): Promise<ReservationResult> {
  const parsed = newReservationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dati non validi." };
  }
  return run("Prenotazione", (db, userId) =>
    createReservation(parsed.data, db, getWooEnv(), userId),
  );
}

export async function updateReservationAction(input: unknown): Promise<ReservationResult> {
  const parsed = editReservationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dati non validi." };
  }
  return run("Modifica della prenotazione", (db, userId) =>
    updateReservation(parsed.data, db, getWooEnv(), userId),
  );
}

export async function cancelReservationAction(id: string): Promise<ReservationResult> {
  if (typeof id !== "string" || id.length > 64) return { ok: false, error: "Dati non validi." };
  return run("Annullamento della prenotazione", async (db, userId) => ({
    number: 0,
    plan: await cancelReservation(id, db, getWooEnv(), userId),
  }));
}
