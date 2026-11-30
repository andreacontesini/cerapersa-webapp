"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authSecrets, hasValidSession } from "@/lib/auth/server";
import {
  checkPassword,
  createSessionToken,
  readSessionState,
  safeNextPath,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
} from "@/lib/auth/session";
import { loginThrottle } from "@/lib/auth/throttle";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function setSession(locked: boolean) {
  (await cookies()).set(
    SESSION_COOKIE,
    await createSessionToken(authSecrets(), Date.now(), { locked }),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_S,
    },
  );
}

/** Blocca la cassa: la sessione resta, ma serve la password per tornare a lavorare. */
export async function lockAction(formData: FormData) {
  if (!(await hasValidSession())) redirect("/login");
  await setSession(true);
  const next = safeNextPath(String(formData.get("next") ?? ""));
  redirect(next === "/" ? "/blocco" : `/blocco?next=${encodeURIComponent(next)}`);
}

export interface UnlockState {
  error?: string;
}

export async function unlockAction(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const state = await readSessionState(token, authSecrets());
  if (state !== "locked") redirect(state === "unlocked" ? "/" : "/login");

  const h = await headers();
  const key = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  const wait = loginThrottle.delayFor(key);
  if (wait > 0) await sleep(wait);

  const password = String(formData.get("password") ?? "");
  if (!password || !(await checkPassword(password, authSecrets()))) {
    loginThrottle.recordFailure(key);
    return { error: "Password non corretta. Riprova." };
  }
  loginThrottle.recordSuccess(key);
  await setSession(false);
  redirect(safeNextPath(String(formData.get("next") ?? "")));
}
