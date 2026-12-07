"use server";

import { refresh } from "next/cache";
import { currentUser, hasValidSession } from "@/lib/auth/server";
import { getCatalog, patchCatalogStock } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { EnvError, getWooEnv } from "@/lib/env";
import { addExpense, parseExpenseInput, removeExpense } from "@/lib/expenses-repo";
import { CHANNEL_PAYMENTS, type PaymentMethod } from "@/lib/direct-sales";
import { getSale, setPayment } from "@/lib/sales-repo";
import { cancelSale, SaleError } from "@/lib/sales-service";
import { StockBusyError, withStockLock } from "@/lib/stock-lock";
import { systemLog } from "@/lib/system-log";
import { WooError, WooWriteBlockedError } from "@/lib/woo/errors";

type Result = { ok: true } | { ok: false; error: string; busy?: true };
const NOT_LOGGED: Result = { ok: false, error: "Sessione scaduta: accedi di nuovo." };

export async function cancelSaleAction(saleId: string): Promise<Result> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  try {
    const db = getDb();
    // Vendite del mercatino: solo con il loro evento attivo; vendite dirette: sempre
    const activeId = await activeEventId();
    const plan = await withStockLock(db, { userName: me.display_name, operation: "cancel" }, () =>
      cancelSale(saleId, activeId, db, getWooEnv(), me.id),
    );
    await patchCatalogStock(
      Object.entries(plan).map(([id, t]) => ({
        id: Number(id),
        ...(t.stock !== undefined ? { stockTotal: t.stock } : {}),
        ...(t.event !== undefined ? { eventStock: t.event } : {}),
      })),
      db,
    ).catch((e) => console.error("Aggiornamento copia catalogo", e));
    refresh();
    return { ok: true };
  } catch (e) {
    if (e instanceof StockBusyError) return { ok: false, error: e.message, busy: true };
    if (e instanceof WooWriteBlockedError) {
      return { ok: false, error: "Modalità test: si annullano solo vendite di prodotti di test." };
    }
    if (e instanceof WooError || e instanceof EnvError) {
      // Problemi di collegamento o configurazione: nel registro (gli errori di cassa no)
      await systemLog(getDb(), {
        level: "warn",
        source: "cassa",
        message: `Annullamento non riuscito: ${e.message}`,
      });
      return { ok: false, error: e.message };
    }
    if (e instanceof SaleError) return { ok: false, error: e.message };
    await systemLog(getDb(), {
      level: "error",
      source: "cassa",
      message: "Annullamento non riuscito: errore imprevisto",
      detail: e,
    });
    return { ok: false, error: "Errore imprevisto: la vendita non è stata annullata." };
  }
}

export async function changePaymentAction(saleId: string, payment: PaymentMethod): Promise<Result> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const db = getDb();
  const found = await getSale(db, saleId);
  if (!found) return { ok: false, error: "Vendita non trovata." };
  // Al mercatino contanti e SumUp, nelle vendite dirette anche PayPal
  if (!CHANNEL_PAYMENTS[found.sale.channel].includes(payment)) {
    return { ok: false, error: "Metodo non valido." };
  }
  await setPayment(db, saleId, payment, me.id);
  refresh();
  return { ok: true };
}

async function activeEventId(): Promise<string | null> {
  const { event } = await getCatalog();
  return event.status === "active" ? event.event.id : null;
}

export async function addExpenseAction(input: { label: string; amount: string }): Promise<Result> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parseExpenseInput(input);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const eventId = await activeEventId();
  if (!eventId) return { ok: false, error: "Nessun evento attivo." };
  await addExpense(getDb(), { eventId, ...parsed.value, createdBy: me.id });
  refresh();
  return { ok: true };
}

export async function removeExpenseAction(id: number): Promise<Result> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const eventId = await activeEventId();
  if (!eventId || !Number.isInteger(id)) return { ok: false, error: "Spesa non trovata." };
  await removeExpense(getDb(), id, eventId);
  refresh();
  return { ok: true };
}
