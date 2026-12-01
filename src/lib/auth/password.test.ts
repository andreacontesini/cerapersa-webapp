import { describe, expect, it } from "vitest";
// Lo stesso hash prodotto dallo script da terminale (npm run user:password)
import { hashPassword as hashFromScript } from "../../../scripts/password-hash.mjs";
import {
  displayNameError,
  hashPassword,
  normalizeUsername,
  passwordError,
  PBKDF2_ITERATIONS,
  usernameError,
  verifyPassword,
} from "./password";

describe("hash delle password", () => {
  it("verifica solo la password giusta, con sale diverso a ogni hash", async () => {
    const a = await hashPassword("candela-ambra");
    const b = await hashPassword("candela-ambra");
    expect(a).not.toBe(b);
    expect(a.startsWith(`pbkdf2-sha256$${PBKDF2_ITERATIONS}$`)).toBe(true);
    expect(await verifyPassword("candela-ambra", a)).toBe(true);
    expect(await verifyPassword("candela-ambrA", a)).toBe(false);
    expect(await verifyPassword("", a)).toBe(false);
  });

  it("utente inesistente (hash null) o hash rovinato: sempre falso", async () => {
    expect(await verifyPassword("qualsiasi", null)).toBe(false);
    for (const bad of [
      "",
      "x",
      "md5$1$a$b",
      "pbkdf2-sha256$abc$AA==$AA==",
      "pbkdf2-sha256$10$%%$%%",
    ]) {
      expect(await verifyPassword("qualsiasi", bad)).toBe(false);
    }
  });

  it("le iterazioni salvate nell'hash vengono rispettate (si possono cambiare in futuro)", async () => {
    const old = await hashPassword("candela-ambra", 1000);
    expect(await verifyPassword("candela-ambra", old)).toBe(true);
  });

  it("l'app accetta le password reimpostate dallo script da terminale", async () => {
    const fromScript = await hashFromScript("password-dal-mac");
    expect(fromScript.startsWith(`pbkdf2-sha256$${PBKDF2_ITERATIONS}$`)).toBe(true);
    expect(await verifyPassword("password-dal-mac", fromScript)).toBe(true);
    expect(await verifyPassword("password-dal-maC", fromScript)).toBe(false);
  });
});

describe("regole", () => {
  it("nome utente: 3–30 caratteri, lettere, numeri, punto e trattino, sempre minuscolo", () => {
    expect(normalizeUsername("  Gilda ")).toBe("gilda");
    for (const ok of ["andrea", "Gilda", "a.c", "andrea-c", "abc123"]) {
      expect(usernameError(ok)).toBeNull();
    }
    for (const bad of ["ab", "a".repeat(31), "andrea c", "andrea@x", "gìlda", ""]) {
      expect(usernameError(bad)).not.toBeNull();
    }
  });

  it("nome visualizzato e password", () => {
    expect(displayNameError("Gilda")).toBeNull();
    expect(displayNameError("  ")).not.toBeNull();
    expect(displayNameError("x".repeat(41))).not.toBeNull();
    expect(passwordError("1234567")).toMatch(/almeno 8/);
    expect(passwordError("12345678")).toBeNull();
    expect(passwordError("12345678", "12345679")).toMatch(/non coincidono/);
  });
});
