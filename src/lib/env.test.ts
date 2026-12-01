import { describe, expect, it } from "vitest";
import { EnvError, parseEnv, schemas } from "./env";

const woo = {
  WOO_BASE_URL: "https://www.cera-persa.it/",
  WOO_CONSUMER_KEY: "ck_abc",
  WOO_CONSUMER_SECRET: "cs_abc",
};

describe("variabili WooCommerce", () => {
  it("accetta una configurazione valida e normalizza l'URL", () => {
    const env = parseEnv(schemas.wooSchema, woo, "WooCommerce");
    expect(env.WOO_BASE_URL).toBe("https://www.cera-persa.it");
    expect(env.WOO_TEST_PRODUCT_ID).toBeNull();
    expect(env.WOO_WRITE_ALLOWLIST).toEqual([]);
  });

  it("legge id di test e allowlist", () => {
    const env = parseEnv(
      schemas.wooSchema,
      { ...woo, WOO_TEST_PRODUCT_ID: "1228", WOO_WRITE_ALLOWLIST: "1228, 964" },
      "WooCommerce",
    );
    expect(env.WOO_TEST_PRODUCT_ID).toBe(1228);
    expect(env.WOO_WRITE_ALLOWLIST).toEqual([1228, 964]);
  });

  it("tratta i valori vuoti come assenti", () => {
    const env = parseEnv(
      schemas.wooSchema,
      { ...woo, WOO_TEST_PRODUCT_ID: "", WOO_WRITE_ALLOWLIST: "" },
      "WooCommerce",
    );
    expect(env.WOO_TEST_PRODUCT_ID).toBeNull();
    expect(env.WOO_WRITE_ALLOWLIST).toEqual([]);
  });

  it("rifiuta http, chiavi sbagliate e allowlist non numerica, elencando tutti i problemi", () => {
    const bad = {
      WOO_BASE_URL: "http://cera-persa.it",
      WOO_CONSUMER_KEY: "abc",
      WOO_WRITE_ALLOWLIST: "12,abc",
    };
    expect(() => parseEnv(schemas.wooSchema, bad, "WooCommerce")).toThrow(EnvError);
    try {
      parseEnv(schemas.wooSchema, bad, "WooCommerce");
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain("WOO_BASE_URL");
      expect(msg).toContain("WOO_CONSUMER_KEY");
      expect(msg).toContain("WOO_CONSUMER_SECRET: mancante");
      expect(msg).toContain("WOO_WRITE_ALLOWLIST");
    }
  });
});

describe("variabili di accesso", () => {
  it("richiede password e segreto di sessione abbastanza lunghi", () => {
    expect(() =>
      parseEnv(schemas.authSchema, { APP_PASSWORD: "corta", SESSION_SECRET: "x" }, "accesso"),
    ).toThrow(/APP_PASSWORD[\s\S]*SESSION_SECRET/);
    expect(
      parseEnv(
        schemas.authSchema,
        { APP_PASSWORD: "una-password-lunga", SESSION_SECRET: "s".repeat(44) },
        "accesso",
      ).APP_PASSWORD,
    ).toBe("una-password-lunga");
  });

  it("la password comune è facoltativa (serve solo al primo avvio)", () => {
    for (const APP_PASSWORD of [undefined, "", "  "]) {
      expect(
        parseEnv(schemas.authSchema, { APP_PASSWORD, SESSION_SECRET: "s".repeat(44) }, "accesso")
          .APP_PASSWORD,
      ).toBeUndefined();
    }
  });
});
