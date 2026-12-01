/**
 * Hash delle password, identico a src/lib/auth/password.ts (formato e iterazioni):
 * "pbkdf2-sha256$<iterazioni>$<sale base64>$<hash base64>".
 * Usato dallo script da terminale; un test controlla che l'app accetti questi hash.
 */
export const PBKDF2_ITERATIONS = 25_000;

export async function hashPassword(password, iterations = PBKDF2_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const hash = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256),
  );
  const b64 = (bytes) => Buffer.from(bytes).toString("base64");
  return `pbkdf2-sha256$${iterations}$${b64(salt)}$${b64(hash)}`;
}
