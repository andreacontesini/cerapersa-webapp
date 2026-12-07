"use server";

import { redirect } from "next/navigation";
import { verifyPassword } from "@/lib/auth/password";
import { clearSession, sessionSecret, setSetupSession, setUserSession } from "@/lib/auth/server";
import { checkSharedPassword, createSetupSessionToken, safeNextPath } from "@/lib/auth/session";
import { clientIp, recordFailure, recordSuccess, throttleAttempt } from "@/lib/auth/request";
import { getUserByUsername, hasUsers, touchLogin } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";
import { getAuthEnv } from "@/lib/env";

export interface LoginState {
  error?: string;
  /** Nome utente da rimettere nel campo dopo un errore */
  username?: string;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? ""));
  const keys = [`ip:${await clientIp()}`, `user:${username.toLowerCase()}`];
  await throttleAttempt(keys);

  if (!username || !password) {
    return { error: "Scrivi nome utente e password.", username };
  }
  const db = getDb();
  const user = await getUserByUsername(db, username);
  // Con un nome utente inesistente si verifica un hash finto: stessi tempi di risposta
  const ok = await verifyPassword(password, user?.password_hash ?? null);
  if (!user || !ok) {
    recordFailure(keys);
    return { error: "Nome utente o password non corretti.", username };
  }
  recordSuccess(keys);
  await setUserSession(user);
  await touchLogin(db, user.id);
  // Si entra dalla pagina richiesta, di base la Cassa (anche senza evento: vendite dirette)
  redirect(user.must_change_password ? "/primo-accesso" : next);
}

/**
 * Primo avvio: finché non esiste nessun utente si entra con la password comune (APP_PASSWORD)
 * e si passa subito alla creazione del proprio account.
 */
export async function firstRunLogin(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (await hasUsers(getDb())) {
    return { error: "Gli account esistono già: entra con il tuo nome utente e la tua password." };
  }
  const shared = getAuthEnv().APP_PASSWORD;
  if (!shared) {
    return { error: "Primo avvio non configurato: crea il primo utente da terminale (README)." };
  }
  const keys = [`ip:${await clientIp()}`];
  await throttleAttempt(keys);
  const password = String(formData.get("password") ?? "");
  if (!password || !(await checkSharedPassword(password, shared, sessionSecret()))) {
    recordFailure(keys);
    return { error: "Password non corretta. Riprova." };
  }
  recordSuccess(keys);
  await setSetupSession(await createSetupSessionToken(sessionSecret()));
  redirect("/benvenuto");
}

export async function logout() {
  await clearSession();
  redirect("/login");
}
