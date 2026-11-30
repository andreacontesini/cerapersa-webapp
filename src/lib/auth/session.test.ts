import { describe, expect, it } from "vitest";
import {
  checkPassword,
  createSessionToken,
  safeNextPath,
  SESSION_MAX_AGE_S,
  verifySessionToken,
} from "./session";

const secrets = { password: "una-password-lunga", secret: "s".repeat(44) };
const T0 = Date.UTC(2026, 11, 8, 9, 0, 0);

describe("password", () => {
  it("accetta solo la password giusta", async () => {
    expect(await checkPassword("una-password-lunga", secrets)).toBe(true);
    expect(await checkPassword("una-password-lungA", secrets)).toBe(false);
    expect(await checkPassword("", secrets)).toBe(false);
  });
});

describe("sessione firmata", () => {
  it("un token appena creato è valido", async () => {
    const token = await createSessionToken(secrets, T0);
    expect(await verifySessionToken(token, secrets, T0 + 1000)).toBe(true);
  });

  it("dura 30 giorni", async () => {
    const token = await createSessionToken(secrets, T0);
    const day = 24 * 3600 * 1000;
    expect(await verifySessionToken(token, secrets, T0 + 29 * day)).toBe(true);
    expect(await verifySessionToken(token, secrets, T0 + SESSION_MAX_AGE_S * 1000)).toBe(false);
  });

  it("decade se cambia la password o il segreto", async () => {
    const token = await createSessionToken(secrets, T0);
    expect(
      await verifySessionToken(token, { ...secrets, password: "nuova-password-123" }, T0),
    ).toBe(false);
    expect(await verifySessionToken(token, { ...secrets, secret: "x".repeat(44) }, T0)).toBe(false);
  });

  it("rifiuta token manomessi o malformati", async () => {
    const token = await createSessionToken(secrets, T0);
    const [body, sig] = token.split(".");
    const forged = JSON.stringify({ v: 1, iat: 0, exp: 9999999999, pv: "x" });
    const forgedBody = btoa(forged).replace(/=+$/, "");
    for (const bad of [
      undefined,
      "",
      "abc",
      `${body}.`,
      `${forgedBody}.${sig}`,
      `${body}.${sig}x`,
      `${body}.${sig}.extra`,
      `${body}.!!!`,
    ]) {
      expect(await verifySessionToken(bad, secrets, T0)).toBe(false);
    }
  });
});

describe("destinazione dopo il login", () => {
  it("permette solo percorsi interni", () => {
    expect(safeNextPath("/carico")).toBe("/carico");
    expect(safeNextPath("/vendite?x=1")).toBe("/vendite?x=1");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath("/api/products")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
