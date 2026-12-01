"use server";

import { redirect } from "next/navigation";
import { verifyPassword } from "@/lib/auth/password";
import { clientIp, recordFailure, recordSuccess, throttleAttempt } from "@/lib/auth/request";
import { currentUser, getSessionUser, setUserSession } from "@/lib/auth/server";
import { safeNextPath } from "@/lib/auth/session";
import { getUserById } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";

/** Blocca la cassa: la sessione resta, ma serve la password di chi l'ha bloccata. */
export async function lockAction(formData: FormData) {
  const user = await currentUser();
  if (!user) redirect("/login");
  await setUserSession(user, { locked: true });
  const next = safeNextPath(String(formData.get("next") ?? ""));
  redirect(next === "/" ? "/blocco" : `/blocco?next=${encodeURIComponent(next)}`);
}

export interface UnlockState {
  error?: string;
}

export async function unlockAction(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const session = await getSessionUser();
  if (!session) redirect("/login");
  if (!session.locked) redirect("/");

  const keys = [`ip:${await clientIp()}`, `user:${session.username}`];
  await throttleAttempt(keys);
  const db = getDb();
  const user = await getUserById(db, session.id);
  const password = String(formData.get("password") ?? "");
  if (!user || !password || !(await verifyPassword(password, user.password_hash))) {
    recordFailure(keys);
    return { error: "Password non corretta. Riprova." };
  }
  recordSuccess(keys);
  await setUserSession(user);
  redirect(safeNextPath(String(formData.get("next") ?? "")));
}
