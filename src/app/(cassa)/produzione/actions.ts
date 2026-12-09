"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { parseCostItemInput, parseCostProductHead, parseFormulaInput, parseQty } from "@/lib/costs";
import {
  createCostProduct,
  deleteCostItem,
  deleteCostProduct,
  getCostData,
  updateCostItem,
  updateFormula,
} from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";
import {
  formulaNeeds,
  parseArrivalInput,
  parseCountInput,
  parseProductionInput,
  parseUseInput,
  productionLine,
  shortages,
} from "@/lib/materials";
import {
  addMaterial,
  cancelProduction,
  recordArrival,
  recordCount,
  recordProduction,
  recordUse,
} from "@/lib/materials-repo";
import { systemLog } from "@/lib/system-log";
import { formatAmount } from "./format";

export type ActionResult = { ok: true } | { ok: false; error: string };
export interface ShortageView {
  name: string;
  need: string;
  stock: string;
}
export type ProductionResult =
  ActionResult | { ok: false; error: string; shortages: ShortageView[] };

const NOT_LOGGED: ActionResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: ActionResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

/** Esegue la scrittura; un errore imprevisto va nel registro di sistema e torna come messaggio. */
async function guarded<T extends ActionResult>(
  what: string,
  fn: () => Promise<T>,
): Promise<T | ActionResult> {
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

/** Nuova materia prima (id null, con giacenza iniziale facoltativa) o modifica dei suoi dati. */
export async function saveMaterialAction(
  id: number | null,
  data: Record<string, string>,
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Voce non valida." };
  const parsed = parseCostItemInput(data);
  if (!parsed.ok) return parsed;
  let initial = 0;
  if (id === null && (data.initialStock ?? "").trim() !== "") {
    const q = parseQty(data.initialStock);
    if (q === null) return { ok: false, error: "Giacenza iniziale non valida." };
    initial = q;
  }
  return guarded("salvataggio materia prima", async () => {
    const db = getDb();
    if (id === null) await addMaterial(db, parsed.value, initial, me.id);
    else await updateCostItem(db, id, parsed.value, me.id);
    refresh();
    return { ok: true } as const;
  });
}

export async function deleteMaterialAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Voce non valida." };
  return guarded("eliminazione materia prima", async (): Promise<ActionResult> => {
    if (!(await deleteCostItem(getDb(), id))) {
      return {
        ok: false,
        error: "La voce è usata in una formula o in una produzione: non si può eliminare.",
      };
    }
    refresh();
    return { ok: true };
  });
}

export async function arrivalAction(
  itemId: number,
  data: { amount: string; mode: "packs" | "units"; note: string },
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(itemId)) return { ok: false, error: "Voce non valida." };
  return guarded("arrivo merce", async (): Promise<ActionResult> => {
    const db = getDb();
    const item = (await getCostData(db)).items.find((i) => i.id === itemId);
    if (!item) return { ok: false, error: "Voce non trovata." };
    const parsed = parseArrivalInput(data, item);
    if (!parsed.ok) return parsed;
    await recordArrival(db, itemId, parsed.value.delta, parsed.value.note, me.id);
    refresh();
    return { ok: true };
  });
}

/** Giacenza scritta a mano (conteggio). */
export async function countAction(
  itemId: number,
  data: { counted: string; note: string },
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(itemId)) return { ok: false, error: "Voce non valida." };
  const parsed = parseCountInput(data);
  if (!parsed.ok) return parsed;
  return guarded("correzione giacenza", async (): Promise<ActionResult> => {
    if (!(await recordCount(getDb(), itemId, parsed.value.counted, parsed.value.note, me.id))) {
      return { ok: false, error: "Voce non trovata." };
    }
    refresh();
    return { ok: true };
  });
}

/** Materia prima usata per altro, fuori dalle formule. */
export async function usedElsewhereAction(
  itemId: number,
  data: { amount: string; note: string },
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(itemId)) return { ok: false, error: "Voce non valida." };
  const parsed = parseUseInput(data);
  if (!parsed.ok) return parsed;
  return guarded("uso per altro", async (): Promise<ActionResult> => {
    if (!(await recordUse(getDb(), itemId, parsed.value.amount, parsed.value.note, me.id))) {
      return { ok: false, error: "Voce non trovata." };
    }
    refresh();
    return { ok: true };
  });
}

/** Registra una produzione; se qualcosa non basta e force è false, restituisce le mancanze. */
export async function productionAction(data: {
  productId: number;
  fragranceId: string;
  qty: string;
  force: boolean;
}): Promise<ProductionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parseProductionInput(data);
  if (!parsed.ok) return parsed;
  return guarded("registrazione produzione", async (): Promise<ProductionResult> => {
    const db = getDb();
    const { products, recipe, items } = await getCostData(db);
    const line = productionLine(parsed.value, recipe);
    if (!products.some((p) => p.id === line.productId)) {
      return { ok: false, error: "Formula non trovata." };
    }
    const needs = formulaNeeds(line.productId, recipe, items, line.fragranceId);
    if (!needs.ok) return needs;
    const missing = shortages(needs.value, line.qty);
    if (missing.length > 0 && !data.force) {
      return {
        ok: false,
        error: "Alcune materie prime non bastano.",
        shortages: missing.map((s) => ({
          name: s.item.name,
          need: formatAmount(s.need, s.item.unit),
          stock: formatAmount(s.stock, s.item.unit),
        })),
      };
    }
    await recordProduction(db, line, needs.value, me.id);
    refresh();
    return { ok: true };
  });
}

export async function cancelProductionAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Produzione non valida." };
  return guarded("annullamento produzione", async (): Promise<ActionResult> => {
    const r = await cancelProduction(getDb(), id, me.id);
    if (r === "missing") return { ok: false, error: "Produzione non trovata." };
    refresh();
    return { ok: true }; // "already": già annullata, niente da fare
  });
}

export interface FormulaForm {
  name: string;
  description: string;
  /** Solo per le formule nuove: il prezzo poi si cambia in Margini */
  price: string;
  lines: { itemId?: number; category?: string; qty: string }[];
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
      await createCostProduct(getDb(), { ...head.value, lines: formula.value.lines }, me.id);
      refresh();
      return { ok: true } as const;
    });
  }
  return guarded("modifica formula", async () => {
    await updateFormula(getDb(), id, formula.value, me.id);
    refresh();
    return { ok: true } as const;
  });
}

export async function deleteFormulaAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Formula non valida." };
  return guarded("eliminazione formula", async (): Promise<ActionResult> => {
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
