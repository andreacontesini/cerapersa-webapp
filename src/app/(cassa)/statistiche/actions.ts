"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { EnvError, getWooEnv } from "@/lib/env";
import { refreshOnlineStats } from "@/lib/online-stats";
import { PAYMENT_LABELS, type PaymentMethod } from "@/lib/direct-sales";
import { getSale, markPaid } from "@/lib/sales-repo";
import { systemLog } from "@/lib/system-log";
import { WooError } from "@/lib/woo/errors";
import { cancelSaleAction } from "../vendite/actions";

export interface OnlineRefreshResult {
  ok?: true;
  error?: string;
}

/** Rilegge gli ordini del negozio online da WooCommerce (sola lettura) e aggiorna la copia. */
export async function refreshOnlineAction(): Promise<OnlineRefreshResult> {
  const me = await currentUser();
  if (!me) return { error: "Sessione scaduta: accedi di nuovo." };
  const db = getDb();
  try {
    await refreshOnlineStats(db, getWooEnv());
  } catch (e) {
    if (e instanceof WooError || e instanceof EnvError) {
      await systemLog(db, {
        level: "warn",
        source: "server",
        message: `Statistiche: ordini online non aggiornati (${e.message})`,
      });
      return { error: e.message };
    }
    throw e;
  }
  refresh();
  return { ok: true };
}

/**
 * Elimina una vendita diretta dalla tendina delle statistiche: è un annullamento (i pezzi tornano
 * in giacenza su WooCommerce) e la vendita sparisce dagli elenchi. Non si modifica: si elimina e
 * si rifà in cassa.
 */
export async function deleteDirectSaleAction(
  saleId: string,
): Promise<{ ok: true } | { ok: false; error: string; busy?: true }> {
  if (!(await currentUser())) return { ok: false, error: "Sessione scaduta: accedi di nuovo." };
  const found = await getSale(getDb(), saleId);
  if (!found || found.sale.channel !== "diretta" || found.sale.status !== "completed") {
    return { ok: false, error: "Vendita diretta non trovata: forse è già stata eliminata." };
  }
  return cancelSaleAction(saleId);
}

/**
 * "Pagamento ottenuto" di una vendita diretta in attesa: la vendita è confermata con il metodo
 * usato davvero. Nessuna giacenza da toccare (i pezzi sono già stati scalati alla vendita).
 */
export async function markDirectSalePaidAction(
  saleId: string,
  payment: PaymentMethod,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await currentUser();
  if (!me) return { ok: false, error: "Sessione scaduta: accedi di nuovo." };
  if (!(payment in PAYMENT_LABELS)) return { ok: false, error: "Metodo di pagamento non valido." };
  if (!(await markPaid(getDb(), saleId, payment, me.id))) {
    return {
      ok: false,
      error: "Vendita non in attesa di pagamento: forse è già stata confermata.",
    };
  }
  refresh();
  return { ok: true };
}
