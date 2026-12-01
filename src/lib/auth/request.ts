import "server-only";
import { headers } from "next/headers";
import { loginThrottle } from "./throttle";

/** Indirizzo IP del dispositivo (Cloudflare lo mette in cf-connecting-ip). */
export async function clientIp() {
  const h = await headers();
  return (
    h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sconosciuto"
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Rallentamento dei tentativi sbagliati: si attende il ritardo più alto tra le chiavi. */
export async function throttleAttempt(keys: string[]) {
  const wait = Math.max(0, ...keys.map((k) => loginThrottle.delayFor(k)));
  if (wait > 0) await sleep(wait);
}

export const recordFailure = (keys: string[]) =>
  keys.forEach((k) => loginThrottle.recordFailure(k));
export const recordSuccess = (keys: string[]) =>
  keys.forEach((k) => loginThrottle.recordSuccess(k));
