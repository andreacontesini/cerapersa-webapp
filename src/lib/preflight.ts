import "server-only";
import { checkBrevo } from "./brevo";
import { refreshCatalog } from "./catalog-cache";
import type { D1Database } from "./db/d1";
import type { BrevoEnv, WooEnv } from "./env";
import { checkWebhooks } from "./online-sync";
import { getState, setState } from "./sync-state";
import { formatEventDate, isoDateInRome } from "./time";
import { wooRequest } from "./woo/client";

/**
 * Prova generale del mercatino: eseguita all'attivazione dell'evento e ripetibile dalla
 * pagina Eventi. Non blocca niente: segnala cosa sistemare prima di arrivare al banco.
 */

export type CheckStatus = "ok" | "warn" | "error";

export interface PreflightCheck {
  id: "woo" | "webhooks" | "db" | "brevo" | "catalog" | "date";
  label: string;
  status: CheckStatus;
  detail: string;
  /** Cosa fare per sistemarlo */
  fix?: string;
}

export interface PreflightResult {
  eventId: string;
  ranAt: string;
  durationMs: number;
  checks: PreflightCheck[];
}

/** Oltre questo tempo WooCommerce è considerato lento. */
export const SLOW_WOO_MS = 4_000;

const key = (eventId: string) => `preflight:${eventId}`;

const seconds = (ms: number) =>
  `${(ms / 1000).toLocaleString("it-IT", { maximumFractionDigits: 1 })} s`;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const names = (list: string[], max = 3) =>
  list.length <= max
    ? list.join(", ")
    : `${list.slice(0, max).join(", ")} e altri ${list.length - max}`;

async function checkWoo(env: WooEnv): Promise<PreflightCheck> {
  const label = "WooCommerce";
  const t = Date.now();
  try {
    await wooRequest(
      "products",
      { query: { per_page: 1, _fields: "id" }, retry: false, timeoutMs: 8_000 },
      env,
    );
    const ms = Date.now() - t;
    return ms < SLOW_WOO_MS
      ? { id: "woo", label, status: "ok", detail: `Risponde in ${seconds(ms)}` }
      : {
          id: "woo",
          label,
          status: "warn",
          detail: `Risponde ma è lento (${seconds(ms)})`,
          fix: "Le vendite funzionano ma saranno più lente. Riprova più tardi: spesso è il sito sotto carico.",
        };
  } catch (e) {
    return {
      id: "woo",
      label,
      status: "error",
      detail: message(e),
      fix: "Senza WooCommerce non si può vendere: controlla che il sito sia online e la connessione di questo dispositivo.",
    };
  }
}

async function checkHooks(db: D1Database, env: WooEnv): Promise<PreflightCheck> {
  const label = "Ordini online";
  try {
    const s = await checkWebhooks(db, env);
    if (!s.ok) {
      return {
        id: "webhooks",
        label,
        status: "warn",
        detail: s.problem ?? "Webhook non attivi",
        fix: "Gli ordini del sito arrivano comunque col controllo ogni 2 minuti. Per riaverli subito ricrea il webhook in WooCommerce → Impostazioni → Avanzate → Webhook.",
      };
    }
    const now = s.reactivatedAt === s.checkedAt;
    return {
      id: "webhooks",
      label,
      status: "ok",
      detail: now
        ? `Webhook riattivati ora (${s.reactivated.join(", ")})`
        : "Webhook attivi: gli ordini del sito tolgono subito i pezzi dal banco",
    };
  } catch (e) {
    return {
      id: "webhooks",
      label,
      status: "warn",
      detail: `Stato dei webhook non leggibile: ${message(e)}`,
      fix: "Gli ordini del sito arrivano comunque col controllo periodico, appena WooCommerce risponde.",
    };
  }
}

async function checkDb(db: D1Database): Promise<PreflightCheck> {
  const label = "Database vendite";
  try {
    await db.prepare("SELECT COUNT(*) AS n FROM events").first();
    return { id: "db", label, status: "ok", detail: "Raggiungibile" };
  } catch (e) {
    return {
      id: "db",
      label,
      status: "error",
      detail: message(e),
      fix: "Senza database le vendite non si registrano: controlla lo stato di Cloudflare D1.",
    };
  }
}

async function checkBrevoStatus(loadEnv: () => BrevoEnv | null): Promise<PreflightCheck> {
  const label = "Brevo (email clienti)";
  let env: BrevoEnv | null;
  try {
    env = loadEnv();
  } catch (e) {
    return {
      id: "brevo",
      label,
      status: "warn",
      detail: "Configurazione di Brevo non valida",
      fix: message(e),
    };
  }
  if (!env) {
    return {
      id: "brevo",
      label,
      status: "ok",
      detail: "Invio spento: le email dei clienti restano solo nella cassa",
    };
  }
  try {
    return { id: "brevo", label, status: "ok", detail: capitalize(await checkBrevo(env)) };
  } catch (e) {
    return {
      id: "brevo",
      label,
      status: "warn",
      detail: capitalize(message(e)),
      fix: "Le vendite funzionano e le email restano salvate: verranno inviate quando Brevo torna a posto. Controlla chiave API e lista su Brevo.",
    };
  }
}

async function checkCatalog(db: D1Database, env: WooEnv): Promise<PreflightCheck> {
  const label = "Prodotti";
  try {
    const { products, unpriced = [] } = await refreshCatalog(db, env);
    if (products.length === 0) {
      return {
        id: "catalog",
        label,
        status: "error",
        detail: "Nessun prodotto vendibile in cassa",
        fix: "Controlla che i prodotti siano pubblicati su WooCommerce, con un prezzo.",
      };
    }
    const zeroPrice = products.filter((p) => p.priceCents <= 0).map((p) => p.name);
    const negative = products
      .filter((p) => p.manageStock && (p.stockTotal ?? 0) < 0)
      .map((p) => p.name);
    const problems: string[] = [];
    if (unpriced.length > 0)
      problems.push(`senza prezzo, non compaiono in cassa: ${names(unpriced)}`);
    if (zeroPrice.length > 0) problems.push(`a prezzo 0 €: ${names(zeroPrice)}`);
    if (negative.length > 0) problems.push(`giacenza negativa: ${names(negative)}`);
    if (problems.length === 0) {
      return { id: "catalog", label, status: "ok", detail: `${products.length} prodotti in cassa` };
    }
    return {
      id: "catalog",
      label,
      status: "warn",
      detail: capitalize(problems.join("; ")),
      fix: "Sistemali su WooCommerce: un prezzo mancante nasconde il prodotto, un prezzo a 0 lo venderebbe gratis, una giacenza negativa sballa il carico.",
    };
  } catch (e) {
    return {
      id: "catalog",
      label,
      status: "error",
      detail: `Prodotti non leggibili: ${message(e)}`,
      fix: "Dipende da WooCommerce: vedi la riga sopra.",
    };
  }
}

function checkDate(eventDate: string, nowMs: number): PreflightCheck {
  const label = "Data";
  const today = isoDateInRome(new Date(nowMs));
  if (eventDate === today) {
    return { id: "date", label, status: "ok", detail: "L'evento è oggi" };
  }
  const when = formatEventDate(eventDate);
  // Attivarlo qualche giorno prima per preparare il carico è normale: non è un problema
  return eventDate > today
    ? {
        id: "date",
        label,
        status: "ok",
        detail: `L'evento è ${when}: ripeti la prova la mattina del mercatino`,
      }
    : {
        id: "date",
        label,
        status: "warn",
        detail: `La data dell'evento (${when}) è già passata`,
        fix: "Correggi la data con Modifica: compare nel riepilogo e nell'elenco degli eventi.",
      };
}

const skipped = async (
  id: PreflightCheck["id"],
  label: string,
  fix: string,
  status: CheckStatus = "warn",
): Promise<PreflightCheck> => ({
  id,
  label,
  status,
  detail: "Non verificabile: WooCommerce non risponde",
  fix,
});

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Esegue tutti i controlli in parallelo e salva il risultato su D1. */
export async function runPreflight(
  db: D1Database,
  env: { woo: WooEnv; brevo: () => BrevoEnv | null },
  event: { id: string; date: string },
  nowMs = Date.now(),
): Promise<PreflightResult> {
  const t = Date.now();
  // Prima WooCommerce da solo: in parallelo con le altre richieste al sito il tempo di
  // risposta risulterebbe gonfiato (l'hosting le serve in coda)
  // Se non risponde, i controlli che lo usano si saltano (aspetterebbero solo altri timeout)
  const woo = await checkWoo(env.woo);
  const wooDown = woo.status === "error";
  const [webhooks, db_, brevo, catalog] = await Promise.all([
    wooDown
      ? skipped(
          "webhooks",
          "Ordini online",
          "Gli ordini del sito arrivano col controllo periodico, appena WooCommerce risponde.",
        )
      : checkHooks(db, env.woo),
    checkDb(db),
    checkBrevoStatus(env.brevo),
    wooDown
      ? skipped("catalog", "Prodotti", "Ripeti la prova quando WooCommerce risponde.", "error")
      : checkCatalog(db, env.woo),
  ]);
  const result: PreflightResult = {
    eventId: event.id,
    ranAt: new Date(nowMs).toISOString(),
    durationMs: Date.now() - t,
    checks: [woo, catalog, webhooks, db_, brevo, checkDate(event.date, nowMs)],
  };
  await setState(db, key(event.id), JSON.stringify(result)).catch((e) =>
    console.error("Prova generale non salvata", e),
  );
  return result;
}

/** Ultima prova generale dell'evento, se c'è. */
export async function getPreflight(
  db: D1Database,
  eventId: string,
): Promise<PreflightResult | null> {
  const value = await getState(db, key(eventId));
  if (!value) return null;
  try {
    return JSON.parse(value) as PreflightResult;
  } catch {
    return null;
  }
}
