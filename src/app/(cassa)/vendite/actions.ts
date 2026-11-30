"use server";

import { refresh } from "next/cache";
import { hasValidSession } from "@/lib/auth/server";
import { getCatalog, patchCatalogStock } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { EnvError } from "@/lib/env";
import { setPayment } from "@/lib/sales-repo";
import { cancelSale, SaleError } from "@/lib/sales-service";
import { WooError, WooWriteBlockedError } from "@/lib/woo/errors";

type Result = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: Result = { ok: false, error: "Sessione scaduta: accedi di nuovo." };

export async function cancelSaleAction(saleId: string): Promise<Result> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  try {
    const { event } = await getCatalog();
    if (event.status !== "active") return { ok: false, error: "Nessun evento attivo." };
    const db = getDb();
    const plan = await cancelSale(saleId, event.event.id, db);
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
    if (e instanceof WooWriteBlockedError) {
      return { ok: false, error: "Modalità test: si annullano solo vendite di prodotti di test." };
    }
    if (e instanceof SaleError || e instanceof WooError || e instanceof EnvError) {
      return { ok: false, error: e.message };
    }
    console.error("Annullamento non riuscito", e);
    return { ok: false, error: "Errore imprevisto: la vendita non è stata annullata." };
  }
}

export async function changePaymentAction(
  saleId: string,
  payment: "contanti" | "sumup",
): Promise<Result> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  if (payment !== "contanti" && payment !== "sumup")
    return { ok: false, error: "Metodo non valido." };
  await setPayment(getDb(), saleId, payment);
  refresh();
  return { ok: true };
}
