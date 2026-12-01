"use server";

import { redirect } from "next/navigation";
import type { AccountFormState } from "@/app/benvenuto/actions";
import { hashPassword, passwordError, usernameError } from "@/lib/auth/password";
import { getSessionUser, setUserSession } from "@/lib/auth/server";
import { getUserById, setUserPassword, updateProfile } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";

/** Primo accesso con password provvisoria: si sceglie la propria (e volendo il nome utente). */
export async function chooseOwnPassword(
  _prev: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const user = await getSessionUser();
  if (!user || user.locked) redirect("/login");
  if (!user.must_change_password) redirect("/");

  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const values = { username };
  const fieldErrors: AccountFormState["fieldErrors"] = {};
  const u = usernameError(username);
  if (u) fieldErrors.username = u;
  const p = passwordError(password, confirm);
  if (p) fieldErrors[password.length < 8 ? "password" : "confirm"] = p;
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const db = getDb();
  if (!(await updateProfile(db, user.id, { username, displayName: user.display_name }))) {
    return { fieldErrors: { username: "Questo nome utente è già usato." }, values };
  }
  await setUserPassword(db, user.id, await hashPassword(password));
  const fresh = await getUserById(db, user.id);
  if (!fresh) redirect("/login");
  await setUserSession(fresh);
  redirect("/");
}
