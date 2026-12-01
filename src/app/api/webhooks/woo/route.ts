import { runInBackground } from "@/lib/background";
import { refreshCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { getWebhookEnv } from "@/lib/env";
import { verifyWebhookSignature } from "@/lib/online-orders";
import { handleOnlineOrder } from "@/lib/online-service";
import { StockBusyError, withStockLock } from "@/lib/stock-lock";
import type { WooOrder } from "@/lib/woo/types";

export const dynamic = "force-dynamic";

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
    console.error(e);
    return new Response("ok");
  }
  const valid = await verifyWebhookSignature(
    body,
    request.headers.get("x-wc-webhook-signature"),
    secret,
  );
  if (!valid) return new Response("Firma non valida", { status: 401 });

  const topic = request.headers.get("x-wc-webhook-topic") ?? "";
  if (!topic.startsWith("order.")) return new Response("ok");

  let order: WooOrder;
  try {
    order = JSON.parse(body) as WooOrder;
  } catch {
    console.error("Webhook WooCommerce: corpo non leggibile");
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
      console.log(`Ordine online ${order.number} (${order.status}): ${outcome}`);
      // La giacenza totale è cambiata (e forse i pezzi al banco): copia del catalogo da rifare
      if (outcome === "applied" || outcome === "reverted" || outcome === "nothing-to-take") {
        await refreshCatalog(db);
      }
    } catch (e) {
      if (e instanceof StockBusyError) {
        // Lo recupera il controllo periodico (online-sync.ts)
        console.warn(`Ordine online ${order.number}: giacenze occupate, rinviato`);
        return;
      }
      console.error(`Ordine online ${order.number}: elaborazione non riuscita`, e);
    }
  });
  return new Response("ok");
}
