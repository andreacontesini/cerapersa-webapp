import { describe, expect, it } from "vitest";
import {
  checkSharedPassword,
  createSetupSessionToken,
  createUserSessionToken,
  readSession,
  safeNextPath,
  SESSION_MAX_AGE_S,
  SETUP_MAX_AGE_S,
} from "./session";

const SECRET = "s".repeat(44);
const T0 = Date.UTC(2026, 11, 8, 9, 0, 0);
const andrea = { id: 1, session_version: 3 };

const b64url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = (body: string) =>
  JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;

describe("password comune del primo avvio", () => {
  it("accetta solo quella giusta", async () => {
    expect(await checkSharedPassword("una-password-lunga", "una-password-lunga", SECRET)).toBe(
      true,
    );
    expect(await checkSharedPassword("una-password-lungA", "una-password-lunga", SECRET)).toBe(
      false,
    );
    expect(await checkSharedPassword("", "una-password-lunga", SECRET)).toBe(false);
  });
});

describe("sessione dell'utente", () => {
  it("contiene utente e versione delle sessioni", async () => {
    const token = await createUserSessionToken(SECRET, andrea, T0);
    expect(await readSession(token, SECRET, T0 + 1000)).toEqual({
      kind: "user",
      uid: 1,
      sv: 3,
      locked: false,
    });
  });

  it("dura 30 giorni", async () => {
    const token = await createUserSessionToken(SECRET, andrea, T0);
    const day = 24 * 3600 * 1000;
    expect(await readSession(token, SECRET, T0 + 29 * day)).not.toBeNull();
    expect(await readSession(token, SECRET, T0 + SESSION_MAX_AGE_S * 1000)).toBeNull();
  });

  it("decade se cambia il segreto", async () => {
    const token = await createUserSessionToken(SECRET, andrea, T0);
    expect(await readSession(token, "x".repeat(44), T0)).toBeNull();
  });

  it("rifiuta token manomessi, malformati o del formato precedente (password comune)", async () => {
    const token = await createUserSessionToken(SECRET, andrea, T0);
    const [body, sig] = token.split(".");
    const otherUser = b64url(JSON.stringify({ ...decode(body), uid: 2 }));
    for (const bad of [
      undefined,
      "",
      "abc",
      `${body}.`,
      `${otherUser}.${sig}`,
      `${body}.${sig}x`,
      `${body}.${sig}.extra`,
      `${body}.!!!`,
    ]) {
      expect(await readSession(bad, SECRET, T0)).toBeNull();
    }
    // Token v1 firmato correttamente ma senza utente: non vale più
    const v1Body = b64url(JSON.stringify({ v: 1, iat: T0 / 1000, exp: T0 / 1000 + 999, pv: "x" }));
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const v1Sig = new Uint8Array(
      await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(v1Body)),
    );
    const v1 = `${v1Body}.${b64url(String.fromCharCode(...v1Sig))}`;
    expect(await readSession(v1, SECRET, T0)).toBeNull();
  });
});

describe("cassa bloccata", () => {
  it("una sessione bloccata resta dell'utente ma è segnata", async () => {
    const locked = await createUserSessionToken(SECRET, andrea, T0, { locked: true });
    expect(await readSession(locked, SECRET, T0)).toMatchObject({ kind: "user", locked: true });
  });

  it("non si sblocca manomettendo il token", async () => {
    const locked = await createUserSessionToken(SECRET, andrea, T0, { locked: true });
    const [body, sig] = locked.split(".");
    const json = decode(body);
    delete json.lk;
    expect(await readSession(`${b64url(JSON.stringify(json))}.${sig}`, SECRET, T0)).toBeNull();
  });
});

describe("sessione di primo avvio", () => {
  it("vale solo 30 minuti e non è di nessun utente", async () => {
    const token = await createSetupSessionToken(SECRET, T0);
    expect(await readSession(token, SECRET, T0 + 1000)).toEqual({ kind: "setup" });
    expect(await readSession(token, SECRET, T0 + SETUP_MAX_AGE_S * 1000)).toBeNull();
  });
});

describe("destinazione dopo il login", () => {
  it("permette solo percorsi interni della cassa", () => {
    expect(safeNextPath("/carico")).toBe("/carico");
    expect(safeNextPath("/vendite?x=1")).toBe("/vendite?x=1");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath("/api/products")).toBe("/");
    expect(safeNextPath("/benvenuto")).toBe("/");
    expect(safeNextPath("/primo-accesso")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
