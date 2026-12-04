"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { parseCostItemInput, parseCostProductInput, parseCostSettingsInput } from "@/lib/costs";
import {
  addCostItem,
  createCostProduct,
  deleteCostItem,
  deleteCostProduct,
  updateCostItem,
  updateCostProduct,
  updateCostSettings,
} from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";

export type CostResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: CostResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };

const validId = (id: unknown) => typeof id === "number" && Number.isInteger(id) && id > 0;

/** Nuova voce (id null) o modifica di una voce esistente. */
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
  if (!(await deleteCostItem(getDb(), id))) {
    return { ok: false, error: "La voce è usata in una ricetta: toglila prima dal prodotto." };
  }
  refresh();
  return { ok: true };
}

export interface CostProductForm {
  name: string;
  description: string;
  price: string;
  lines: { itemId: number; qty: string }[];
}

/** Nuovo prodotto (id null) o modifica di nome, descrizione, prezzo e ricetta. */
export async function saveCostProductAction(
  id: number | null,
  data: CostProductForm,
): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Prodotto non valido." };
  const parsed = parseCostProductInput(data);
  if (!parsed.ok) return parsed;
  const db = getDb();
  if (id === null) await createCostProduct(db, parsed.value, me.id);
  else await updateCostProduct(db, id, parsed.value, me.id);
  refresh();
  return { ok: true };
}

export async function deleteCostProductAction(id: number): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Prodotto non valido." };
  await deleteCostProduct(getDb(), id);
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
