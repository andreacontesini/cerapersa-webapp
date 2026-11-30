import "server-only";
import { cookies } from "next/headers";
import { getAuthEnv } from "@/lib/env";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export const authSecrets = () => {
  const env = getAuthEnv();
  return { password: env.APP_PASSWORD, secret: env.SESSION_SECRET };
};

/** Seconda verifica, vicino ai dati: il proxy è solo il primo controllo. */
export async function hasValidSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, authSecrets());
}

/** Per le route API: restituisce una risposta 401 se la sessione non è valida, altrimenti null. */
export async function unauthorizedResponse(): Promise<Response | null> {
  if (await hasValidSession()) return null;
  return Response.json(
    { error: "Accesso richiesto" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
