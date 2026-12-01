"use server";

import { redirect } from "next/navigation";
import { displayNameError, hashPassword, passwordError, usernameError } from "@/lib/auth/password";
import { getSession, setUserSession } from "@/lib/auth/server";
import { createFirstUser, touchLogin } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";

export interface AccountFormState {
  error?: string;
  fieldErrors?: Partial<Record<"username" | "displayName" | "password" | "confirm", string>>;
  values?: { username?: string; displayName?: string };
}

/** Primo account, creato con la sessione di primo avvio. */
export async function createFirstAccount(
  _prev: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  if ((await getSession())?.kind !== "setup") {
    return { error: "Sessione di primo avvio scaduta: rientra dalla pagina di accesso." };
  }
  const username = String(formData.get("username") ?? "");
  const displayName = String(formData.get("displayName") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const values = { username, displayName };
  const fieldErrors: AccountFormState["fieldErrors"] = {};
  const u = usernameError(username);
  if (u) fieldErrors.username = u;
  const d = displayNameError(displayName);
  if (d) fieldErrors.displayName = d;
  const p = passwordError(password, confirm);
  if (p) fieldErrors[password.length < 8 ? "password" : "confirm"] = p;
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const db = getDb();
  const res = await createFirstUser(db, {
    username,
    displayName,
    passwordHash: await hashPassword(password),
  });
  if (!res.ok) {
    return { error: "Il primo account esiste già: entra con nome utente e password.", values };
  }
  await setUserSession(res.user);
  await touchLogin(db, res.user.id);
  redirect("/account?benvenuto=1");
}
