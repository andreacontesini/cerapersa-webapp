import type { BrevoEnv } from "./env";

export interface BrevoContact {
  email: string;
  firstName: string | null;
  lastName: string | null;
  eventName: string;
}

/**
 * Corpo della richiesta a Brevo: crea il contatto o lo aggiorna se esiste già
 * (updateEnabled). Nome e cognome vuoti non vengono inviati, così non cancellano quelli presenti.
 */
export function brevoContactPayload(c: BrevoContact, env: BrevoEnv) {
  const attributes: Record<string, string> = { [env.BREVO_ATTR_EVENT]: c.eventName };
  if (c.firstName) attributes[env.BREVO_ATTR_FIRSTNAME] = c.firstName;
  if (c.lastName) attributes[env.BREVO_ATTR_LASTNAME] = c.lastName;
  return {
    email: c.email,
    attributes,
    updateEnabled: true,
    ...(env.BREVO_LIST_ID ? { listIds: [env.BREVO_LIST_ID] } : {}),
  };
}

export class BrevoError extends Error {
  override name = "BrevoError";
}

/** Crea o aggiorna il contatto su Brevo. */
export async function upsertBrevoContact(
  c: BrevoContact,
  env: BrevoEnv,
): Promise<"created" | "updated"> {
  let res: Response;
  try {
    res = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(brevoContactPayload(c, env)),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new BrevoError("Brevo non raggiungibile");
  }
  if (res.status === 201) return "created";
  if (res.status === 204) return "updated";
  const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
  throw new BrevoError(
    `Brevo ha rifiutato il contatto (${res.status}${body.message ? `: ${body.message}` : ""})`,
  );
}

/**
 * Controllo in sola lettura per la prova generale: chiave valida e lista presente.
 * Con una lista configurata basta leggere la lista (una chiave non valida dà 401).
 */
export async function checkBrevo(env: BrevoEnv): Promise<string> {
  const path = env.BREVO_LIST_ID ? `contacts/lists/${env.BREVO_LIST_ID}` : "account";
  let res: Response;
  try {
    res = await fetch(`https://api.brevo.com/v3/${path}`, {
      headers: { "api-key": env.BREVO_API_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new BrevoError("Brevo non raggiungibile");
  }
  if (res.status === 401) throw new BrevoError("chiave API non valida o revocata");
  if (res.status === 404 && env.BREVO_LIST_ID) {
    throw new BrevoError(`la lista n. ${env.BREVO_LIST_ID} non esiste più`);
  }
  if (!res.ok) throw new BrevoError(`Brevo ha risposto con un errore (${res.status})`);
  if (!env.BREVO_LIST_ID) return "chiave valida";
  const list = (await res.json().catch(() => ({}))) as { name?: string };
  return `chiave valida, lista "${list.name ?? env.BREVO_LIST_ID}"`;
}
