"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { isProductionKind, parseFormulaInput, parsePieces, MAX_PIECES } from "@/lib/stock";
import { needsFor } from "@/lib/stock-production";
import {
  addToPlan,
  clearPlan,
  getStockData,
  markProduced,
  removePlanRow,
  saveFormula,
  setPlanQty,
} from "@/lib/stock-repo";
import { systemLog } from "@/lib/system-log";

export type ActionResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: ActionResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: ActionResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const PIECES: ActionResult = { ok: false, error: `Pezzi: un numero intero da 1 a ${MAX_PIECES}.` };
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

/** Aggiunge alla produzione dopo aver ricontrollato formula e fragranza sul server. */
export async function addToPlanAction(
  kind: string,
  fragranceId: number,
  qty: string,
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!isProductionKind(kind)) return { ok: false, error: "Tipo di produzione non valido." };
  if (!validId(fragranceId)) return { ok: false, error: "Scegli la fragranza." };
  const n = parsePieces(qty);
  if (n === null) return PIECES;
  return guarded("aggiunta alla produzione", async () => {
    const db = getDb();
    const check = needsFor(kind, fragranceId, n, await getStockData(db));
    if (!check.ok) return check;
    await addToPlan(db, kind, fragranceId, n, me.id);
    refresh();
    return { ok: true };
  });
}

export async function saveFormulaAction(
  kind: string,
  data: { fragranceQty: string; lines: { itemId: number; qty: string }[] },
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!isProductionKind(kind)) return { ok: false, error: "Tipo di produzione non valido." };
  const parsed = parseFormulaInput({
    fragranceQty: data?.fragranceQty,
    lines: Array.isArray(data?.lines) ? data.lines : [],
  });
  if (!parsed.ok) return parsed;
  return guarded("salvataggio formula", async () => {
    await saveFormula(getDb(), kind, parsed.value);
    refresh();
    return { ok: true };
  });
}

export async function setPlanQtyAction(id: number, qty: string): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  const n = parsePieces(qty);
  if (n === null) return PIECES;
  return guarded("modifica della produzione", async () => {
    if (!(await setPlanQty(getDb(), id, n, me.id))) {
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
  return guarded("riga della produzione", async () => {
    await removePlanRow(getDb(), id);
    refresh();
    return { ok: true };
  });
}

export async function clearPlanAction(): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  return guarded("svuotamento della produzione", async () => {
    await clearPlan(getDb());
    refresh();
    return { ok: true };
  });
}

/** Riga prodotta: scala il magazzino o dice cosa manca. */
export async function markProducedAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  return guarded("produzione completata", async () => {
    const r = await markProduced(getDb(), id, me.id);
    if (!r.ok) return r;
    refresh();
    return { ok: true };
  });
}
