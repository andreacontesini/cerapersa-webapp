"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { parseFragranceInput, parseGrams } from "@/lib/fragrances";
import { deleteFragrance, saveFragrance, setFragranceStock } from "@/lib/fragrances-repo";
import { systemLog } from "@/lib/system-log";

export type FragranceResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: FragranceResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: FragranceResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

async function guarded(what: string, fn: () => Promise<FragranceResult>): Promise<FragranceResult> {
  try {
    return await fn();
  } catch (e) {
    await systemLog(getDb(), {
      level: "error",
      source: "server",
      message: `Fragranze: ${what} non riuscito`,
      detail: e instanceof Error ? e.message : String(e),
    }).catch(() => {});
    return FAILED;
  }
}

export async function saveFragranceAction(
  id: number | null,
  data: Record<string, string>,
): Promise<FragranceResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Fragranza non valida." };
  const parsed = parseFragranceInput(data);
  if (!parsed.ok) return parsed;
  return guarded("salvataggio fragranza", async () => {
    const r = await saveFragrance(getDb(), id, parsed.value, me.id);
    if (r === "duplicate") {
      return { ok: false, error: `Esiste già una fragranza chiamata «${parsed.value.name}».` };
    }
    if (r === "missing") return { ok: false, error: "Fragranza non trovata." };
    refresh();
    return { ok: true };
  });
}

export async function setFragranceStockAction(id: number, grams: string): Promise<FragranceResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Fragranza non valida." };
  const g = parseGrams(grams);
  if (g === null)
    return { ok: false, error: "Giacenza non valida: scrivi i grammi, per esempio 240." };
  return guarded("giacenza fragranza", async () => {
    if (!(await setFragranceStock(getDb(), id, g, me.id))) {
      return { ok: false, error: "Fragranza non trovata." };
    }
    refresh();
    return { ok: true };
  });
}

export async function deleteFragranceAction(id: number): Promise<FragranceResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Fragranza non valida." };
  return guarded("eliminazione fragranza", async () => {
    await deleteFragrance(getDb(), id);
    refresh();
    return { ok: true };
  });
}
