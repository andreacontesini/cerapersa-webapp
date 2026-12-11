"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { parseQty, parseStock, parseStockItemInput } from "@/lib/stock";
import { correctStock, deleteStockItem, receiveStock, saveStockItem } from "@/lib/stock-repo";
import { systemLog } from "@/lib/system-log";

export type StockResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: StockResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: StockResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const MISSING: StockResult = { ok: false, error: "Elemento non trovato: ricarica la pagina." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

async function guarded(what: string, fn: () => Promise<StockResult>): Promise<StockResult> {
  try {
    return await fn();
  } catch (e) {
    await systemLog(getDb(), {
      level: "error",
      source: "server",
      message: `Magazzino: ${what} non riuscito`,
      detail: e instanceof Error ? e.message : String(e),
    }).catch(() => {});
    return FAILED;
  }
}

export async function saveStockItemAction(
  id: number | null,
  data: Record<string, string>,
): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return MISSING;
  const parsed = parseStockItemInput(data ?? {});
  if (!parsed.ok) return parsed;
  return guarded("salvataggio elemento", async () => {
    const r = await saveStockItem(getDb(), id, parsed.value, me.id);
    if (r === "duplicate") {
      return { ok: false, error: `Esiste già un elemento chiamato «${parsed.value.name}».` };
    }
    if (r === "category") {
      return {
        ok: false,
        error:
          "Una fragranza non può diventare un'altra categoria (e viceversa): creane uno nuovo.",
      };
    }
    if (r === "missing") return MISSING;
    refresh();
    return { ok: true };
  });
}

export async function receiveStockAction(id: number, qty: string): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return MISSING;
  const n = parseQty(qty);
  if (n === null) return { ok: false, error: "Arrivati: scrivi una quantità, per esempio 250." };
  return guarded("carico arrivo", async () => {
    if (!(await receiveStock(getDb(), id, n, me.id))) return MISSING;
    refresh();
    return { ok: true };
  });
}

export async function correctStockAction(id: number, qty: string): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return MISSING;
  const n = parseStock(qty);
  if (n === null) return { ok: false, error: "Giacenza non valida: scrivi per esempio 240 o 0." };
  return guarded("correzione giacenza", async () => {
    if (!(await correctStock(getDb(), id, n, me.id))) return MISSING;
    refresh();
    return { ok: true };
  });
}

export async function deleteStockItemAction(id: number): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return MISSING;
  return guarded("eliminazione elemento", async () => {
    const r = await deleteStockItem(getDb(), id);
    if (r === "used") {
      return {
        ok: false,
        error: "È usato in una formula o nella produzione: toglilo prima da lì.",
      };
    }
    if (r === "missing") return MISSING;
    refresh();
    return { ok: true };
  });
}
