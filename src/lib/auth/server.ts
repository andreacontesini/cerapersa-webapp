import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db/server";
import { getAuthEnv } from "@/lib/env";
import {
  createUserSessionToken,
  LAST_USER_COOKIE,
  readSession,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  SETUP_MAX_AGE_S,
  type Session,
} from "./session";
import { getUserById, toPublicUser, type PublicUser } from "./users-repo";

export const sessionSecret = () => getAuthEnv().SESSION_SECRET;

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

/** Sessione dal cookie (solo firma e scadenza). */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return readSession(token, sessionSecret());
});

/**
 * Utente della sessione, letto da D1: null se la sessione non è valida, se l'utente non esiste
 * o se nel frattempo ha cambiato password (versione delle sessioni diversa).
 * Restituito anche se la cassa è bloccata o la password è provvisoria: vedi `locked`.
 */
export const getSessionUser = cache(
  async (): Promise<(PublicUser & { locked: boolean }) | null> => {
    const session = await getSession();
    if (session?.kind !== "user") return null;
    const user = await getUserById(getDb(), session.uid);
    if (!user || user.session_version !== session.sv) return null;
    return { ...toPublicUser(user), locked: session.locked };
  },
);

/** Utente che può lavorare: sessione valida, non bloccata, password non provvisoria. */
export async function currentUser(): Promise<PublicUser | null> {
  const user = await getSessionUser();
  if (!user || user.locked || user.must_change_password) return null;
  return user;
}

/** Seconda verifica, vicino ai dati: il proxy controlla solo la firma. */
export async function hasValidSession(): Promise<boolean> {
  return (await currentUser()) !== null;
}

/** Per le pagine della cassa: utente che lavora, altrimenti alla pagina giusta. */
export async function requireUser(): Promise<PublicUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.locked) redirect("/blocco");
  if (user.must_change_password) redirect("/primo-accesso");
  return user;
}

/** Per le route API: risposta 401 se la sessione non è valida, altrimenti null. */
export async function unauthorizedResponse(): Promise<Response | null> {
  if (await hasValidSession()) return null;
  return Response.json(
    { error: "Accesso richiesto" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

/** Scrive il cookie di sessione dell'utente (e ricorda il nome utente sul dispositivo). */
export async function setUserSession(
  user: { id: number; session_version: number; username: string },
  opts: { locked?: boolean } = {},
) {
  const jar = await cookies();
  jar.set(
    SESSION_COOKIE,
    await createUserSessionToken(sessionSecret(), user, Date.now(), opts),
    cookieOptions(SESSION_MAX_AGE_S),
  );
  jar.set(LAST_USER_COOKIE, user.username, cookieOptions(365 * 24 * 60 * 60));
}

export async function setSetupSession(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SETUP_MAX_AGE_S));
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
