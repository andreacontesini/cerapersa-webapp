"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { EnvError, getWooEnv } from "@/lib/env";
import { refreshOnlineStats } from "@/lib/online-stats";
import { systemLog } from "@/lib/system-log";
import { WooError } from "@/lib/woo/errors";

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
