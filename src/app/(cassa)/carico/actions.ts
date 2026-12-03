"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { currentUser } from "@/lib/auth/server";
import { invalidateCatalog, patchCatalogStock } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { EnvError, getWooEnv } from "@/lib/env";
import {
  addEventProduct,
  deleteEventProduct,
  eventProductHasSales,
  eventProductRowId,
  getEventProduct,
  isEventOnlyId,
  parseEventProductInput,
  updateEventProduct,
} from "@/lib/event-products";
import { getActiveEvent, setEventStock } from "@/lib/event-stock-repo";
import { validSalesCount } from "@/lib/sales-repo";
import { loadPosSnapshot, pendingOnlineAlerts, writableFor } from "@/lib/events";
import { setEventStatus } from "@/lib/events-repo";
import { planLoad, type LoadConflict } from "@/lib/load";
import { StockBusyError, withStockLock, type LockOperation } from "@/lib/stock-lock";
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
      // Negativo = prodotto creato solo per l'evento
      id: z
        .number()
        .int()
        .refine((id) => id !== 0),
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

const LOCKED_ERROR = "Il carico è bloccato perché ci sono già vendite: sbloccalo per modificarlo.";

/**
 * Operazione su un prodotto creato per l'evento: col blocco delle giacenze, solo con un evento
 * attivo e, dalla prima vendita, solo a carico sbloccato. Poi la copia del catalogo si rifà.
 */
async function withEventProducts(
  operation: LockOperation,
  unlocked: boolean,
  fn: (ctx: { eventId: string; userId: number }) => Promise<LoadResult>,
): Promise<LoadResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  try {
    const db = getDb();
    return await withStockLock(db, { userName: me.display_name, operation }, async () => {
      const event = await getActiveEvent(db);
      if (!event) return { error: "Nessun evento attivo." };
      if (!unlocked && (await validSalesCount(db, event.id)) > 0) return { error: LOCKED_ERROR };
      const res = await fn({ eventId: event.id, userId: me.id });
      if (res.ok) {
        await invalidateCatalog(db).catch((e) => console.error("Aggiornamento copia catalogo", e));
        refresh();
      }
      return res;
    });
  } catch (e) {
    return describe(e);
  }
}

/** Nuovo prodotto solo per l'evento (non su WooCommerce), con i suoi pezzi al banco. */
export async function createEventProduct(
  input: { category: string; name: string; price: string; qty: string },
  opts: { unlocked?: boolean } = {},
): Promise<LoadResult> {
  const parsed = parseEventProductInput(input, true);
  if (!parsed.ok) return { error: parsed.error };
  const value = { ...parsed.value, qty: parsed.value.qty ?? 0 };
  return withEventProducts("load", opts.unlocked === true, async ({ eventId, userId }) => {
    await addEventProduct(getDb(), eventId, value, userId);
    return { ok: true, saved: 1 };
  });
}

/** Cambia nome, categoria e prezzo di un prodotto dell'evento. */
export async function editEventProduct(
  posId: number,
  input: { category: string; name: string; price: string },
  opts: { unlocked?: boolean } = {},
): Promise<LoadResult> {
  if (!Number.isInteger(posId) || !isEventOnlyId(posId)) return { error: "Prodotto non valido." };
  const parsed = parseEventProductInput(input, false);
  if (!parsed.ok) return { error: parsed.error };
  return withEventProducts("load", opts.unlocked === true, async ({ eventId }) => {
    const db = getDb();
    const rowId = eventProductRowId(posId);
    if (!(await getEventProduct(db, eventId, rowId))) return { error: "Prodotto non trovato." };
    await updateEventProduct(db, eventId, rowId, parsed.value);
    return { ok: true, saved: 1 };
  });
}

/** Elimina un prodotto dell'evento, solo se non compare in nessuna vendita. */
export async function removeEventProduct(
  posId: number,
  opts: { unlocked?: boolean } = {},
): Promise<LoadResult> {
  if (!Number.isInteger(posId) || !isEventOnlyId(posId)) return { error: "Prodotto non valido." };
  return withEventProducts("load", opts.unlocked === true, async ({ eventId }) => {
    const db = getDb();
    const rowId = eventProductRowId(posId);
    const row = await getEventProduct(db, eventId, rowId);
    if (!row) return { error: "Prodotto non trovato." };
    if (await eventProductHasSales(db, posId)) {
      return {
        error: `${row.name} compare già nelle vendite: non si può eliminare. Metti 0 pezzi al banco.`,
      };
    }
    await deleteEventProduct(db, eventId, rowId);
    return { ok: true, saved: 1 };
  });
}
