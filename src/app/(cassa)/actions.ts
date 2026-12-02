"use server";

import { currentUser, hasValidSession } from "@/lib/auth/server";
import { markAlertHandled } from "@/lib/alerts-repo";
import { runInBackground } from "@/lib/background";
import { syncSaleToBrevo } from "@/lib/brevo-sync";
import { patchCatalogStock } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { EnvError, getWooEnv } from "@/lib/env";
import { saleInputSchema } from "@/lib/sale";
import { registerSale, SaleError, type SaleResult } from "@/lib/sales-service";
import { StockBusyError, withStockLock } from "@/lib/stock-lock";
import { systemLog } from "@/lib/system-log";
import { WooError, WooWriteBlockedError } from "@/lib/woo/errors";

export type ConfirmSaleResult =
  | { ok: true; sale: SaleResult }
  /** busy: un'altra operazione sulle giacenze è in corso (la cassa riprova da sola) */
  | { ok: false; error: string; busy?: true };

export async function confirmSale(input: unknown): Promise<ConfirmSaleResult> {
  const me = await currentUser();
  if (!me) return { ok: false, error: "Sessione scaduta: accedi di nuovo." };
  const parsed = saleInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Dati della vendita non validi: ricarica la cassa." };
  }
  try {
    const db = getDb();
    // Un'operazione sulle giacenze alla volta: rilettura e scrittura avvengono col blocco
    const sale = await withStockLock(db, { userName: me.display_name, operation: "sale" }, () =>
      registerSale(parsed.data, db, getWooEnv(), me.id),
    );
    // La copia del catalogo riceve subito i nuovi valori: la griglia si aggiorna senza attese
    await patchCatalogStock(
      Object.entries(sale.stockPlan).map(([id, t]) => ({
        id: Number(id),
        ...(t.stock !== undefined ? { stockTotal: t.stock } : {}),
        ...(t.event !== undefined ? { eventStock: t.event } : {}),
      })),
      db,
    ).catch((e) => console.error("Aggiornamento copia catalogo", e));
    // Cliente con email: inviato a Brevo dopo la risposta, la cassa non aspetta
    if (parsed.data.customerEmail.trim()) {
      runInBackground("Invio a Brevo", () => syncSaleToBrevo(parsed.data.saleId, db));
    }
    return { ok: true, sale };
  } catch (e) {
    if (e instanceof StockBusyError) return { ok: false, error: e.message, busy: true };
    if (e instanceof WooWriteBlockedError) {
      return { ok: false, error: "Modalità test: si possono vendere solo i prodotti di test." };
    }
    if (e instanceof WooError || e instanceof EnvError) {
      // Problemi di collegamento o configurazione: nel registro (gli errori di cassa no)
      await systemLog(getDb(), {
        level: "warn",
        source: "cassa",
        message: `Vendita non riuscita: ${e.message}`,
      });
      return { ok: false, error: e.message };
    }
    if (e instanceof SaleError) return { ok: false, error: e.message };
    await systemLog(getDb(), {
      level: "error",
      source: "cassa",
      message: "Vendita non registrata: errore imprevisto",
      detail: e,
    });
    return { ok: false, error: "Errore imprevisto: la vendita non è stata registrata." };
  }
}

/** "Messo da parte" / "Rimesso al banco" su un avviso di ordine online. */
export async function handleAlert(id: number): Promise<{ ok: boolean; error?: string }> {
  if (!(await hasValidSession())) return { ok: false, error: "Sessione scaduta: accedi di nuovo." };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Avviso non valido." };
  await markAlertHandled(getDb(), id);
  return { ok: true };
}
