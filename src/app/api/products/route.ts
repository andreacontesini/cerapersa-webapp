import { openAlerts } from "@/lib/alerts-repo";
import { runInBackground } from "@/lib/background";
import { retryBrevoSync } from "@/lib/brevo-sync";
import { unauthorizedResponse } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { getEventGoal } from "@/lib/expenses-repo";
import { EnvError, getWooEnv } from "@/lib/env";
import { getOnlineStatus, runOnlineChecks } from "@/lib/online-sync";
import { getCatalog, refreshCatalog } from "@/lib/catalog-cache";
import { reservedByProduct } from "@/lib/reservations";
import { WooError } from "@/lib/woo/errors";

// Sempre dati freschi: le giacenze cambiano a ogni vendita
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const denied = await unauthorizedResponse();
    if (denied) return denied;
    const { products, event, testMode, fetchedAt } = await getCatalog();
    const db = getDb();
    const active = event.status === "active";
    const [alerts, online, goal] = active
      ? await Promise.all([
          openAlerts(db, event.event.id),
          getOnlineStatus(db),
          getEventGoal(db, event.event.id),
        ])
      : [[], null, null];
    // Vendita diretta: pezzi prenotati per prodotto ("N prenotati" sulle schede)
    const reserved = active ? {} : await reservedByProduct(db).catch(() => ({}));
    // Invii a Brevo non riusciti: si ritentano in background
    runInBackground("Nuovo tentativo Brevo", () => retryBrevoSync(db));
    // Rete di sicurezza degli ordini online (al massimo ogni 90 s, vedi online-sync.ts)
    if (active) {
      runInBackground("Controllo ordini online", async () => {
        const env = getWooEnv();
        if (await runOnlineChecks(db, env)) await refreshCatalog(db, env);
      });
    }
    return Response.json(
      {
        products,
        event,
        alerts,
        onlineWarning: online?.warning ?? null,
        goal,
        reserved,
        testMode,
        fetchedAt: new Date(fetchedAt).toISOString(),
      },
      { headers: noStore },
    );
  } catch (e) {
    if (e instanceof EnvError || e instanceof WooError) {
      console.error(e);
      return Response.json(
        { error: e.message },
        { status: e instanceof EnvError ? 500 : 502, headers: noStore },
      );
    }
    throw e;
  }
}
