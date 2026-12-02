import "server-only";
import { upsertBrevoContact } from "./brevo";
import type { D1Database } from "./db/d1";
import { getBrevoEnv, type BrevoEnv } from "./env";
import { getSale, markBrevo, salesToSyncWithBrevo, type SaleRow } from "./sales-repo";
import { systemLog } from "./system-log";

async function syncRow(sale: SaleRow, db: D1Database, env: BrevoEnv) {
  if (!sale.customer_email) return;
  try {
    await upsertBrevoContact(
      {
        email: sale.customer_email,
        firstName: sale.customer_first_name,
        lastName: sale.customer_last_name,
        eventName: sale.event_name,
      },
      env,
    );
    await markBrevo(db, sale.id, { ok: true });
    if (sale.brevo_status === "error") {
      await systemLog(db, {
        level: "info",
        source: "brevo",
        message: `Cliente della vendita n. ${sale.event_number} di ${sale.event_name} inviato a Brevo dopo un nuovo tentativo`,
      });
    }
  } catch (e) {
    await markBrevo(db, sale.id, { ok: false, error: (e as Error).message });
    // Solo il primo errore: la cassa ritenta ogni 30 s e il registro si riempirebbe
    if (sale.brevo_status !== "error") {
      await systemLog(db, {
        level: "warn",
        source: "brevo",
        message: `Cliente della vendita n. ${sale.event_number} di ${sale.event_name} non inviato a Brevo (riprovo da solo): ${(e as Error).message}`,
      });
    }
  }
}

/** Dopo una vendita con email: invia il cliente a Brevo (se Brevo è configurato). */
export async function syncSaleToBrevo(
  saleId: string,
  db: D1Database,
  env: BrevoEnv | null = getBrevoEnv(),
) {
  if (!env) return;
  const found = await getSale(db, saleId);
  if (found && found.sale.brevo_status !== "synced") await syncRow(found.sale, db, env);
}

/** Rete di sicurezza: ritenta gli invii non riusciti o mai partiti (vendite di almeno 1 minuto fa). */
export async function retryBrevoSync(db: D1Database, env: BrevoEnv | null = getBrevoEnv()) {
  if (!env) return 0;
  const pending = await salesToSyncWithBrevo(db, new Date(Date.now() - 60_000).toISOString());
  for (const s of pending) await syncRow(s, db, env);
  return pending.length;
}
