"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { parseCostProductHead, parseFormulaInput } from "@/lib/costs";
import { createCostProduct, deleteCostProduct, updateFormula } from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";
import { calculate, MAX_PIECES, parsePlanInput } from "@/lib/production-plan";
import { addToPlan, clearPlan, removePlanRow, setPlanQty } from "@/lib/production-plan-repo";
import { getProductionPageData } from "@/lib/production-repo";
import { systemLog } from "@/lib/system-log";

export type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_LOGGED: ActionResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: ActionResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

async function guarded(what: string, fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (e) {
    await systemLog(getDb(), {
      level: "error",
      source: "server",
      message: `Produzione: ${what} non riuscito`,
      detail: e instanceof Error ? e.message : String(e),
    }).catch(() => {});
    return FAILED;
  }
}

/** Aggiunge al piano dopo aver ricontrollato prodotto e fragranza sul server. */
export async function addToPlanAction(data: {
  productId: number;
  fragranceId: string;
  qty: string;
}): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parsePlanInput(data);
  if (!parsed.ok) return parsed;
  return guarded("aggiunta al piano", async () => {
    const db = getDb();
    const d = await getProductionPageData(db);
    const { productId, fragranceId, qty } = parsed.value;
    const check = calculate(productId, fragranceId, qty, d);
    if (!check.ok) return check;
    // un prodotto senza riga fragranza non tiene la fragranza scelta
    await addToPlan(db, productId, check.value.fragrance ? fragranceId : null, qty, me.id);
    refresh();
    return { ok: true };
  });
}

export async function setPlanQtyAction(id: number, qty: string): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  const q = qty.trim();
  if (!/^\d{1,4}$/.test(q) || Number(q) < 1 || Number(q) > MAX_PIECES) {
    return { ok: false, error: `Pezzi: un numero intero da 1 a ${MAX_PIECES}.` };
  }
  return guarded("modifica del piano", async () => {
    if (!(await setPlanQty(getDb(), id, Number(q), me.id))) {
      return { ok: false, error: "Riga non trovata: ricarica la pagina." };
    }
    refresh();
    return { ok: true };
  });
}

export async function removePlanRowAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  return guarded("riga del piano", async () => {
    await removePlanRow(getDb(), id);
    refresh();
    return { ok: true };
  });
}

export async function clearPlanAction(): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  return guarded("svuotamento del piano", async () => {
    await clearPlan(getDb());
    refresh();
    return { ok: true };
  });
}

export interface FormulaForm {
  name: string;
  description: string;
  kind: string;
  /** Solo per le formule nuove: il prezzo poi si cambia in Margini */
  price: string;
  lines: { itemId?: number; qty: string }[];
}

export async function saveFormulaAction(
  id: number | null,
  data: FormulaForm,
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Formula non valida." };
  const formula = parseFormulaInput(data);
  if (!formula.ok) return formula;
  if (id === null) {
    const head = parseCostProductHead(data);
    if (!head.ok) return head;
    return guarded("creazione formula", async () => {
      await createCostProduct(
        getDb(),
        { ...head.value, kind: formula.value.kind, lines: formula.value.lines },
        me.id,
      );
      refresh();
      return { ok: true };
    });
  }
  return guarded("modifica formula", async () => {
    await updateFormula(getDb(), id, formula.value, me.id);
    refresh();
    return { ok: true };
  });
}

export async function deleteFormulaAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Formula non valida." };
  return guarded("eliminazione formula", async () => {
    if (!(await deleteCostProduct(getDb(), id))) {
      return {
        ok: false,
        error: "La formula è usata da una produzione registrata: non si può eliminare.",
      };
    }
    refresh();
    return { ok: true };
  });
}
