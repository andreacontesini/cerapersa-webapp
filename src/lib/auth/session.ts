/**
 * Sessione firmata con HMAC-SHA256 (Web Crypto: funziona in Node e su Cloudflare).
 * Token: base64url(payload JSON) + "." + base64url(firma).
 * Il payload contiene un'impronta della password: cambiando APP_PASSWORD tutte le sessioni decadono.
 */

export const SESSION_COOKIE = "cp_session";
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60; // 30 giorni: niente login a metà mercatino

export interface AuthSecrets {
  password: string;
  secret: string;
}

interface Payload {
  v: 1;
  iat: number;
  exp: number;
  pv: string;
}

const enc = new TextEncoder();

function toB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function sign(secret: string, data: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(data)));
}

/** Impronta breve della password, legata al segreto (non rivela la password). */
async function passwordVersion({ password, secret }: AuthSecrets): Promise<string> {
  return toB64Url((await sign(secret, `pw:${password}`)).slice(0, 12));
}

/** Confronto della password in tempo costante (crypto.subtle.verify). */
export async function checkPassword(attempt: string, secrets: AuthSecrets): Promise<boolean> {
  const key = await hmacKey(secrets.secret);
  const expected = await crypto.subtle.sign("HMAC", key, enc.encode(`login:${secrets.password}`));
  return crypto.subtle.verify("HMAC", key, expected, enc.encode(`login:${attempt}`));
}

export async function createSessionToken(
  secrets: AuthSecrets,
  now: number = Date.now(),
): Promise<string> {
  const iat = Math.floor(now / 1000);
  const payload: Payload = {
    v: 1,
    iat,
    exp: iat + SESSION_MAX_AGE_S,
    pv: await passwordVersion(secrets),
  };
  const body = toB64Url(enc.encode(JSON.stringify(payload)));
  return `${body}.${toB64Url(await sign(secrets.secret, body))}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  secrets: AuthSecrets,
  now: number = Date.now(),
): Promise<boolean> {
  if (!token) return false;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return false;
  const sigBytes = fromB64Url(sig);
  if (!sigBytes) return false;
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secrets.secret),
    sigBytes,
    enc.encode(body),
  );
  if (!valid) return false;
  const raw = fromB64Url(body);
  if (!raw) return false;
  let payload: Payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(raw)) as Payload;
  } catch {
    return false;
  }
  if (payload.v !== 1 || typeof payload.exp !== "number") return false;
  if (payload.exp <= Math.floor(now / 1000)) return false;
  return payload.pv === (await passwordVersion(secrets));
}

/** Destinazione dopo il login: solo percorsi interni (niente redirect verso altri siti). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/api/")) return "/";
  return next;
}
