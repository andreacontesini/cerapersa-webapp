"use server";

import { refresh } from "next/cache";
import {
  displayNameError,
  hashPassword,
  passwordError,
  usernameError,
  verifyPassword,
} from "@/lib/auth/password";
import { clientIp, recordFailure, recordSuccess, throttleAttempt } from "@/lib/auth/request";
import { currentUser, setUserSession } from "@/lib/auth/server";
import { createUser, getUserById, setUserPassword, updateProfile } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";

type Field = "username" | "displayName" | "current" | "password" | "confirm";

export interface AccountActionState {
  ok?: string;
  error?: string;
  fieldErrors?: Partial<Record<Field, string>>;
  values?: Partial<Record<"username" | "displayName", string>>;
}

const NOT_LOGGED: AccountActionState = { error: "Sessione scaduta: accedi di nuovo." };
const text = (formData: FormData, k: string) => String(formData.get(k) ?? "");

/**
 * Il mio account: nome visualizzato, nome utente e (facoltativa) nuova password.
 * Serve sempre la password attuale. Cambiando password le altre sessioni dell'utente decadono.
 */
export async function updateMyAccount(
  _prev: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const displayName = text(formData, "displayName");
  const username = text(formData, "username");
  const current = text(formData, "current");
  const password = text(formData, "password");
  const confirm = text(formData, "confirm");
  const values = { displayName, username };

  const fieldErrors: AccountActionState["fieldErrors"] = {};
  const d = displayNameError(displayName);
  if (d) fieldErrors.displayName = d;
  const u = usernameError(username);
  if (u) fieldErrors.username = u;
  if (password || confirm) {
    const p = passwordError(password, confirm);
    if (p) fieldErrors[password.length < 8 ? "password" : "confirm"] = p;
  }
  if (!current) fieldErrors.current = "Serve la password attuale per salvare le modifiche.";
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const db = getDb();
  const keys = [`ip:${await clientIp()}`, `user:${me.username}`];
  await throttleAttempt(keys);
  const row = await getUserById(db, me.id);
  if (!row || !(await verifyPassword(current, row.password_hash))) {
    recordFailure(keys);
    return { fieldErrors: { current: "Password attuale non corretta." }, values };
  }
  recordSuccess(keys);

  if (!(await updateProfile(db, me.id, { username, displayName }))) {
    return { fieldErrors: { username: "Questo nome utente è già usato." }, values };
  }
  if (password) {
    await setUserPassword(db, me.id, await hashPassword(password));
    // Questa sessione resta valida (nuovo cookie), le altre decadono
    const fresh = await getUserById(db, me.id);
    if (fresh) await setUserSession(fresh);
  }
  refresh();
  return {
    ok: password
      ? "Modifiche salvate. Con la nuova password gli altri dispositivi dovranno rientrare."
      : "Modifiche salvate.",
  };
}

/** Account di un altro operatore, con password provvisoria da cambiare al primo accesso. */
export async function addOperator(
  _prev: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const displayName = text(formData, "displayName");
  const username = text(formData, "username");
  const password = text(formData, "password");
  const values = { displayName, username };

  const fieldErrors: AccountActionState["fieldErrors"] = {};
  const d = displayNameError(displayName);
  if (d) fieldErrors.displayName = d;
  const u = usernameError(username);
  if (u) fieldErrors.username = u;
  const p = passwordError(password);
  if (p) fieldErrors.password = p;
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const res = await createUser(getDb(), {
    username,
    displayName,
    passwordHash: await hashPassword(password),
    createdBy: me.id,
  });
  if (!res.ok) return { fieldErrors: { username: "Questo nome utente è già usato." }, values };
  refresh();
  return {
    ok: `Account di ${displayName.trim()} creato. Al primo accesso sceglierà la sua password.`,
  };
}
