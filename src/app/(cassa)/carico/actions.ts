"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { currentUser } from "@/lib/auth/server";
import { invalidateCatalog, patchCatalogStock } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { EnvError, getWooEnv } from "@/lib/env";
import { setEventStock } from "@/lib/event-stock-repo";
import { validSalesCount } from "@/lib/sales-repo";
import { loadPosSnapshot, pendingOnlineAlerts, writableFor } from "@/lib/events";
import { setEventStatus } from "@/lib/events-repo";
import { planLoad, type LoadConflict } from "@/lib/load";
import { StockBusyError, withStockLock } from "@/lib/stock-lock";
import { WooError, WooWriteBlockedError } from "@/lib/woo/errors";

export interface LoadResult {
  ok?: boolean;
  saved?: number;
  error?: string;
  conflicts?: LoadConflict[];
  /** Un'altra operazione sulle giacenze è in corso: la cassa riprova da sola */
  busy?: true;
}

const NOT_LOGGED = { error: "Sessione scaduta: accedi di nuovo." };

const entriesSchema = z
  .array(
    z.object({
      id: z.number().int().positive(),
      eventStock: z.number().nullable(),
      expectedTotal: z.number().int().nullable(),
    }),
  )
  .max(500);

function describe(e: unknown): LoadResult {
  if (e instanceof StockBusyError) return { error: e.message, busy: true };
  if (e instanceof WooError || e instanceof WooWriteBlockedError || e instanceof EnvError) {
    return { error: e.message };
  }
  throw e;
}

/** Salva i pezzi portati al banco: solo su D1, WooCommerce non viene toccato. */
export async function saveLoad(
  input: unknown,
  opts: { unlocked?: boolean } = {},
): Promise<LoadResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = entriesSchema.safeParse(input);
  if (!parsed.success) return { error: "Dati del carico non validi: ricarica la pagina." };
  try {
    return await withStockLock(getDb(), { userName: me.display_name, operation: "load" }, () =>
      saveLoadLocked(parsed.data, opts.unlocked === true),
    );
  } catch (e) {
    return describe(e);
  }
}

async function saveLoadLocked(
  entries: z.infer<typeof entriesSchema>,
  unlocked: boolean,
): Promise<LoadResult> {
  try {
    const env = getWooEnv();
    const db = getDb();
    // Totali letti adesso: se un ordine online ha cambiato un totale, lo scopriamo qui
    const snap = await loadPosSnapshot(env, db);
    if (snap.event.status !== "active") {
      return { error: "Nessun evento attivo: crea l'evento prima di caricare i pezzi." };
    }
    // Dalla prima vendita il carico è bloccato: si modifica solo dopo lo sblocco confermato
    if (!unlocked && (await validSalesCount(db, snap.event.event.id)) > 0) {
      return {
        error: "Il carico è bloccato perché ci sono già vendite: sbloccalo per modificarlo.",
      };
    }
    const plan = planLoad(entries, snap.products, writableFor(env));
    if (plan.errors.length > 0) return { error: plan.errors.join(" ") };
    if (plan.conflicts.length > 0) return { conflicts: plan.conflicts };
    if (plan.updates.length > 0) {
      await setEventStock(
        db,
        snap.event.event.id,
        plan.updates.map((u) => ({ id: u.id, qty: u.eventStock })),
      );
      await patchCatalogStock(
        plan.updates.map((u) => ({ id: u.id, eventStock: u.eventStock })),
        db,
      ).catch((e) => console.error("Aggiornamento copia catalogo", e));
    }
    refresh();
    return { ok: true, saved: plan.updates.length };
  } catch (e) {
    return describe(e);
  }
}

/**
 * Chiude l'evento: resta tra i conclusi con vendite, spese e pezzi rimasti.
 * I pezzi rimasti tornano "a casa" senza scritture: WooCommerce ha sempre avuto il totale.
 */
export async function closeEvent(): Promise<LoadResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  try {
    return await withStockLock(getDb(), { userName: me.display_name, operation: "close" }, () =>
      closeEventLocked(),
    );
  } catch (e) {
    return describe(e);
  }
}

async function closeEventLocked(): Promise<LoadResult> {
  try {
    const db = getDb();
    const snap = await loadPosSnapshot(getWooEnv(), db);
    if (snap.event.status !== "active") return { error: "Nessun evento attivo da chiudere." };
    const alerts = await pendingOnlineAlerts(snap.event.event.id);
    if (alerts.length > 0) {
      return {
        error: `Ci sono ${alerts.length} avvisi di ordini online da gestire nella cassa: completali prima di chiudere.`,
      };
    }
    await setEventStatus(db, snap.event.event.id, "closed");
    await invalidateCatalog(db).catch((e) => console.error("Aggiornamento copia catalogo", e));
    refresh();
    return { ok: true };
  } catch (e) {
    return describe(e);
  }
}
