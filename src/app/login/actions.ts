"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authSecrets } from "@/lib/auth/server";
import {
  checkPassword,
  createSessionToken,
  safeNextPath,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
} from "@/lib/auth/session";
import { loginThrottle } from "@/lib/auth/throttle";

export interface LoginState {
  error?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function clientKey() {
  const h = await headers();
  return (
    h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sconosciuto"
  );
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? ""));
  const key = await clientKey();

  const wait = loginThrottle.delayFor(key);
  if (wait > 0) await sleep(wait);

  const secrets = authSecrets();
  if (!password || !(await checkPassword(password, secrets))) {
    loginThrottle.recordFailure(key);
    return { error: "Password non corretta. Riprova." };
  }

  loginThrottle.recordSuccess(key);
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(secrets), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  redirect(next);
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
