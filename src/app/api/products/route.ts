import { openAlerts } from "@/lib/alerts-repo";
import { unauthorizedResponse } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { getCatalog } from "@/lib/catalog-cache";
import { EnvError } from "@/lib/env";
import { WooError } from "@/lib/woo/errors";

// Sempre dati freschi: le giacenze cambiano a ogni vendita
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const denied = await unauthorizedResponse();
    if (denied) return denied;
    const { products, event, testMode, fetchedAt } = await getCatalog();
    const alerts = event.status === "active" ? await openAlerts(getDb(), event.event.id) : [];
    return Response.json(
      { products, event, alerts, testMode, fetchedAt: new Date(fetchedAt).toISOString() },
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
