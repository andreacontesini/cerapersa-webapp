/**
 * Sessione firmata con HMAC-SHA256 (Web Crypto: funziona in Node e su Cloudflare).
 * Token: base64url(payload JSON) + "." + base64url(firma).
 *
 * Formato v2 (Step 15): la sessione è di un utente (id + versione delle sue sessioni, che
 * cresce a ogni cambio password) oppure di "primo avvio" (nessun utente ancora: serve solo a
 * creare il primo account). I token del formato precedente (password comune) non valgono più.
 *
 * Qui si verificano solo firma e scadenza; che l'utente esista e che la versione sia ancora
 * quella giusta lo controlla il server leggendo D1 (lib/auth/server.ts).
 */

export const SESSION_COOKIE = "cp_session";
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60; // 30 giorni: niente login a metà mercatino
/** La sessione di primo avvio serve solo a creare il primo account. */
export const SETUP_MAX_AGE_S = 30 * 60;
/** Ultimo nome utente usato su questo dispositivo (per precompilare l'accesso). */
export const LAST_USER_COOKIE = "cp_last_user";

interface Payload {
  v: 2;
  iat: number;
  exp: number;
  /** Utente (assente nella sessione di primo avvio) */
  uid?: number;
  /** Versione delle sessioni dell'utente al momento dell'accesso */
  sv?: number;
  /** 1 = sessione di primo avvio */
  st?: 1;
  /** 1 = cassa bloccata: serve la password per tornare a lavorare */
  lk?: 1;
}

export type Session =
  { kind: "user"; uid: number; sv: number; locked: boolean } | { kind: "setup" };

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

/**
 * Password comune del primo avvio (APP_PASSWORD), confrontata in tempo costante.
 * Vale solo finché non esiste nessun utente.
 */
export async function checkSharedPassword(
  attempt: string,
  password: string,
  secret: string,
): Promise<boolean> {
  const key = await hmacKey(secret);
  const expected = await crypto.subtle.sign("HMAC", key, enc.encode(`login:${password}`));
  return crypto.subtle.verify("HMAC", key, expected, enc.encode(`login:${attempt}`));
}

async function encode(payload: Payload, secret: string): Promise<string> {
  const body = toB64Url(enc.encode(JSON.stringify(payload)));
  return `${body}.${toB64Url(await sign(secret, body))}`;
}

/** Sessione di un utente (bloccata o no). */
export function createUserSessionToken(
  secret: string,
  user: { id: number; session_version: number },
  now: number = Date.now(),
  opts: { locked?: boolean } = {},
): Promise<string> {
  const iat = Math.floor(now / 1000);
  return encode(
    {
      v: 2,
      iat,
      exp: iat + SESSION_MAX_AGE_S,
      uid: user.id,
      sv: user.session_version,
      ...(opts.locked ? { lk: 1 as const } : {}),
    },
    secret,
  );
}

/** Sessione di primo avvio: dura 30 minuti e apre solo la creazione del primo account. */
export function createSetupSessionToken(secret: string, now: number = Date.now()) {
  const iat = Math.floor(now / 1000);
  return encode({ v: 2, iat, exp: iat + SETUP_MAX_AGE_S, st: 1 }, secret);
}

/** Legge il token: null se manca, è manomesso, scaduto o del formato precedente. */
export async function readSession(
  token: string | undefined | null,
  secret: string,
  now: number = Date.now(),
): Promise<Session | null> {
  if (!token) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const sigBytes = fromB64Url(sig);
  if (!sigBytes) return null;
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    sigBytes,
    enc.encode(body),
  );
  if (!valid) return null;
  const raw = fromB64Url(body);
  if (!raw) return null;
  let p: Payload;
  try {
    p = JSON.parse(new TextDecoder().decode(raw)) as Payload;
  } catch {
    return null;
  }
  if (p.v !== 2 || typeof p.exp !== "number") return null;
  if (p.exp <= Math.floor(now / 1000)) return null;
  if (p.st === 1) return { kind: "setup" };
  if (!Number.isInteger(p.uid) || !Number.isInteger(p.sv)) return null;
  return { kind: "user", uid: p.uid!, sv: p.sv!, locked: p.lk === 1 };
}

/** Destinazione dopo il login: solo percorsi interni (niente redirect verso altri siti). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (
    next === "/login" ||
    next.startsWith("/login?") ||
    next.startsWith("/api/") ||
    next.startsWith("/benvenuto") ||
    next.startsWith("/primo-accesso")
  ) {
    return "/";
  }
  return next;
}
