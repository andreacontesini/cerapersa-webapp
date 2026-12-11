"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { parseCostItemInput, parseCostProductHead, parseCostSettingsInput } from "@/lib/costs";
import {
  addCostItem,
  deleteCostItem,
  deleteCostProduct,
  updateCostItem,
  updateCostProductHead,
  updateCostSettings,
} from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";

export type CostResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: CostResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };

const validId = (id: unknown) => typeof id === "number" && Number.isInteger(id) && id > 0;

export interface CostProductForm {
  name: string;
  description: string;
  price: string;
}

/** Nome, descrizione e prezzo di vendita; le righe della formula si cambiano in Produzione. */
export async function saveCostProductAction(
  id: number,
  data: CostProductForm,
): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Prodotto non valido." };
  const parsed = parseCostProductHead(data);
  if (!parsed.ok) return parsed;
  await updateCostProductHead(getDb(), id, parsed.value, me.id);
  refresh();
  return { ok: true };
}

export async function deleteCostProductAction(id: number): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Prodotto non valido." };
  if (!(await deleteCostProduct(getDb(), id))) {
    return {
      ok: false,
      error: "Il prodotto è usato da una produzione registrata in passato: non si può eliminare.",
    };
  }
  refresh();
  return { ok: true };
}

export async function saveCostSettingsAction(data: Record<string, string>): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parseCostSettingsInput(data);
  if (!parsed.ok) return parsed;
  await updateCostSettings(getDb(), parsed.value, me.id);
  refresh();
  return { ok: true };
}

/** Nuova voce di costo (id null) o modifica di nome, unità, confezione, prezzo e nota. */
export async function saveCostItemAction(
  id: number | null,
  data: Record<string, string>,
): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Voce non valida." };
  const parsed = parseCostItemInput(data);
  if (!parsed.ok) return parsed;
  const db = getDb();
  if (id === null) await addCostItem(db, parsed.value, me.id);
  else await updateCostItem(db, id, parsed.value, me.id);
  refresh();
  return { ok: true };
}

export async function deleteCostItemAction(id: number): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Voce non valida." };
  const r = await deleteCostItem(getDb(), id);
  if (r === "locked") {
    return { ok: false, error: "La voce Fragranza serve alle formule: non si può eliminare." };
  }
  if (r === "used") {
    return { ok: false, error: "La voce è usata in una formula: toglila prima da lì." };
  }
  refresh();
  return { ok: true };
}
