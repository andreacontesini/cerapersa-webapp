import { openAlerts } from "@/lib/alerts-repo";
import { unauthorizedResponse } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { buildCatalog, readActiveEvent } from "@/lib/catalog";
import { EnvError, getWooEnv } from "@/lib/env";
import { fetchProducts } from "@/lib/woo/client";
import { WooError } from "@/lib/woo/errors";
import { isTestMode } from "@/lib/woo/guard";

// Sempre dati freschi: le giacenze cambiano a ogni vendita
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const denied = await unauthorizedResponse();
    if (denied) return denied;
    const env = getWooEnv();
    const testMode = isTestMode(env.WOO_WRITE_ALLOWLIST);
    const raw = await fetchProducts(env);
    const products = buildCatalog(raw, { testProductId: env.WOO_TEST_PRODUCT_ID, testMode });
    // L'evento si legge solo dai prodotti che compaiono in cassa
    const posIds = new Set(products.map((p) => p.id));
    const event = readActiveEvent(raw.filter((p) => posIds.has(p.id)));
    const alerts = event.status === "active" ? await openAlerts(getDb(), event.event.id) : [];
    return Response.json(
      { products, event, alerts, testMode, fetchedAt: new Date().toISOString() },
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
