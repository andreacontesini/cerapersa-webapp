import { runInBackground } from "@/lib/background";
import { refreshCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { getWebhookEnv } from "@/lib/env";
import { verifyWebhookSignature } from "@/lib/online-orders";
import { handleOnlineOrder, type WebhookOutcome } from "@/lib/online-service";
import { StockBusyError, withStockLock } from "@/lib/stock-lock";
import { systemLog } from "@/lib/system-log";
import type { WooOrder } from "@/lib/woo/types";

export const dynamic = "force-dynamic";

/** Esiti da scrivere nel registro (gli altri, es. ordine non pagato o già visto, no). */
const ORDER_OUTCOME_TEXT: Partial<Record<WebhookOutcome, string>> = {
  applied: 'pezzi presi dal banco, avviso "Metti da parte" in cassa',
  "nothing-to-take": "ricevuto, a casa c'erano abbastanza pezzi",
  reverted: "annullato o rimborsato, pezzi rimessi al banco",
};

/**
 * Webhook WooCommerce (argomenti "Ordine creato" e "Ordine aggiornato").
 * Pubblico (fuori dal login) ma protetto dalla firma HMAC. Risponde subito e lavora dopo:
 * WooCommerce disattiva i webhook che rispondono lentamente o con errori, quindi si risponde
 * 200 in ogni caso tranne la firma sbagliata. Un ordine non elaborato qui viene comunque
 * recuperato dal controllo periodico (online-sync.ts).
 */
export async function POST(request: Request) {
  const body = await request.text();

  // Alla creazione del webhook WooCommerce invia una prova "webhook_id=…": basta rispondere 200
  if (/^webhook_id=\d+/.test(body)) return new Response("ok");

  let secret: string;
  try {
    secret = getWebhookEnv().WOO_WEBHOOK_SECRET;
  } catch (e) {
    // Senza segreto non si può verificare la firma: niente elaborazione, ma nessun errore
    // verso WooCommerce (gli ordini arrivano col controllo periodico)
    await systemLog(getDb(), {
      level: "error",
      source: "webhook",
      message:
        "Segreto del webhook non configurato: gli ordini arrivano solo dal controllo periodico",
      detail: e,
    });
    return new Response("ok");
  }
  const valid = await verifyWebhookSignature(
    body,
    request.headers.get("x-wc-webhook-signature"),
    secret,
  );
  if (!valid) {
    await systemLog(getDb(), {
      level: "warn",
      source: "webhook",
      message: "Notifica con firma non valida rifiutata (segreto diverso tra WooCommerce e cassa?)",
    });
    return new Response("Firma non valida", { status: 401 });
  }

  const topic = request.headers.get("x-wc-webhook-topic") ?? "";
  if (!topic.startsWith("order.")) return new Response("ok");

  let order: WooOrder;
  try {
    order = JSON.parse(body) as WooOrder;
  } catch {
    await systemLog(getDb(), {
      level: "warn",
      source: "webhook",
      message: "Notifica di WooCommerce non leggibile: ignorata",
    });
    return new Response("ok");
  }
  if (!order?.id || !Array.isArray(order.line_items)) return new Response("ok");

  const db = getDb();
  runInBackground(`Ordine online ${order.number}`, async () => {
    try {
      // Aspetta la fine di una vendita in corso (stesso blocco delle giacenze)
      const outcome = await withStockLock(
        db,
        { userName: null, operation: "online" },
        () => handleOnlineOrder(order, db),
        { waitMs: 15_000 },
      );
      const text = ORDER_OUTCOME_TEXT[outcome];
      if (text) {
        await systemLog(db, {
          level: "info",
          source: "ordini",
          message: `Ordine online n. ${order.number}: ${text}`,
        });
      }
      // La giacenza totale è cambiata (e forse i pezzi al banco): copia del catalogo da rifare
      if (outcome === "applied" || outcome === "reverted" || outcome === "nothing-to-take") {
        await refreshCatalog(db);
      }
    } catch (e) {
      if (e instanceof StockBusyError) {
        // Lo recupera il controllo periodico (online-sync.ts)
        await systemLog(db, {
          level: "warn",
          source: "ordini",
          message: `Ordine online n. ${order.number} rinviato: cassa occupata, lo recupera il controllo periodico`,
        });
        return;
      }
      await systemLog(db, {
        level: "error",
        source: "ordini",
        message: `Ordine online n. ${order.number} non elaborato: lo riprova il controllo periodico`,
        detail: e,
      });
    }
  });
  return new Response("ok");
}
