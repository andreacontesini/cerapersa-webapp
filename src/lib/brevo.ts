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
