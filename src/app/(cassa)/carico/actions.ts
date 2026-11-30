"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { hasValidSession } from "@/lib/auth/server";
import { META_EVENT_STOCK } from "@/lib/catalog";
import { EnvError, getWooEnv } from "@/lib/env";
import { invalidateCatalog, patchCatalogStock } from "@/lib/catalog-cache";
import { loadPosSnapshot, pendingOnlineAlerts, writableFor } from "@/lib/events";
import {
  clearEventMeta,
  closeTargets,
  eventStockMetaValue,
  planLoad,
  type LoadConflict,
} from "@/lib/load";
import { batchUpdateProducts } from "@/lib/woo/client";
import { WooError, WooWriteBlockedError } from "@/lib/woo/errors";

export interface LoadResult {
  ok?: boolean;
  saved?: number;
  error?: string;
  conflicts?: LoadConflict[];
}

const NOT_LOGGED = { error: "Sessione scaduta: accedi di nuovo." };

const entriesSchema = z
  .array(
    z.object({
      id: z.number().int().positive(),
      eventStock: z.number().nullable(),
      expectedTotal: z.number().int().nullable(),
    }),
  )
  .max(500);

function describe(e: unknown): { error: string } {
  if (e instanceof WooError || e instanceof WooWriteBlockedError || e instanceof EnvError) {
    return { error: e.message };
  }
  throw e;
}

export async function saveLoad(input: unknown): Promise<LoadResult> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const parsed = entriesSchema.safeParse(input);
  if (!parsed.success) return { error: "Dati del carico non validi: ricarica la pagina." };
  try {
    const env = getWooEnv();
    // Dati letti adesso: se un ordine online ha cambiato un totale, lo scopriamo qui
    const snap = await loadPosSnapshot(env);
    if (snap.event.status !== "active") {
      return { error: "Nessun evento attivo: crea l'evento prima di caricare i pezzi." };
    }
    const plan = planLoad(parsed.data, snap.products, writableFor(env));
    if (plan.errors.length > 0) return { error: plan.errors.join(" ") };
    if (plan.conflicts.length > 0) return { conflicts: plan.conflicts };
    if (plan.updates.length > 0) {
      await batchUpdateProducts(
        plan.updates.map((u) => ({
          id: u.id,
          meta_data: [{ key: META_EVENT_STOCK, value: eventStockMetaValue(u.eventStock) }],
        })),
        env,
      );
      await patchCatalogStock(
        plan.updates.map((u) => ({ id: u.id, eventStock: u.eventStock })),
      ).catch((e) => console.error("Aggiornamento copia catalogo", e));
    }
    refresh();
    return { ok: true, saved: plan.updates.length };
  } catch (e) {
    return describe(e);
  }
}

export async function closeEvent(): Promise<LoadResult> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  try {
    const env = getWooEnv();
    const snap = await loadPosSnapshot(env);
    if (snap.event.status === "none") return { error: "Nessun evento attivo da chiudere." };
    if (snap.event.status === "active") {
      const alerts = await pendingOnlineAlerts(snap.event.event.id);
      if (alerts.length > 0) {
        return {
          error: `Ci sono ${alerts.length} avvisi di ordini online da gestire nella cassa: completali prima di chiudere.`,
        };
      }
    }
    const targets = closeTargets(snap.raw, writableFor(env));
    if (targets.length > 0) {
      await batchUpdateProducts(
        targets.map((id) => ({ id, meta_data: clearEventMeta() })),
        env,
      );
    }
    await invalidateCatalog().catch((e) => console.error("Aggiornamento copia catalogo", e));
    refresh();
    return { ok: true, saved: targets.length };
  } catch (e) {
    return describe(e);
  }
}
