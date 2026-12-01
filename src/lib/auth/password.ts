/**
 * Password degli operatori: hash PBKDF2-SHA256 con sale casuale (Web Crypto, nessuna dipendenza).
 * Formato salvato: "pbkdf2-sha256$<iterazioni>$<sale base64>$<hash base64>".
 * Le iterazioni stanno nell'hash: si possono aumentare in futuro senza invalidare quelle vecchie.
 *
 * Lo stesso formato è prodotto da scripts/password-hash.mjs (reimpostazione da terminale).
 */

/** ~3 ms su un Mac recente: resta dentro i 10 ms di CPU per richiesta di Cloudflare (piano gratuito). */
export const PBKDF2_ITERATIONS = 25_000;
const PREFIX = "pbkdf2-sha256";
const enc = new TextEncoder();

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

function fromB64(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256),
  );
}

export async function hashPassword(
  password: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, iterations);
  return `${PREFIX}$${iterations}$${toB64(salt)}$${toB64(hash)}`;
}

/** Hash finto per i nomi utente inesistenti: la risposta impiega lo stesso tempo. */
const DUMMY_HASH =
  "pbkdf2-sha256$25000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

/** Confronto in tempo costante. Con `stored` null verifica un hash finto e restituisce false. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [prefix, iter, saltB64, hashB64] = (stored ?? DUMMY_HASH).split("$");
  const iterations = Number(iter);
  const salt = fromB64(saltB64 ?? "");
  const expected = fromB64(hashB64 ?? "");
  if (prefix !== PREFIX || !Number.isInteger(iterations) || iterations < 1 || !salt || !expected) {
    return false;
  }
  const actual = await derive(password, salt, iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0 && stored !== null;
}

/* ---------- Regole su nome utente, nome visualizzato e password ---------- */

export const normalizeUsername = (value: string) => value.trim().toLowerCase();

export function usernameError(value: string): string | null {
  const v = normalizeUsername(value);
  if (v.length < 3 || v.length > 30) return "Il nome utente deve avere da 3 a 30 caratteri.";
  if (!/^[a-z0-9.-]+$/.test(v)) {
    return "Nel nome utente usa solo lettere, numeri, punto e trattino (niente spazi).";
  }
  return null;
}

export function displayNameError(value: string): string | null {
  const v = value.trim();
  if (v.length < 1) return "Scrivi il nome da mostrare in cassa.";
  if (v.length > 40) return "Il nome da mostrare può avere al massimo 40 caratteri.";
  return null;
}

export function passwordError(value: string, confirm?: string): string | null {
  if (value.length < 8) return "La password deve avere almeno 8 caratteri.";
  if (value.length > 200) return "La password è troppo lunga.";
  if (confirm !== undefined && value !== confirm) return "Le due password non coincidono.";
  return null;
}
