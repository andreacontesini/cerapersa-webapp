import { afterEach, describe, expect, it, vi } from "vitest";
import type { WooEnv } from "@/lib/env";
import { batchUpdateProducts, wooGetAll, wooRequest } from "./client";
import { WooError, WooWriteBlockedError } from "./errors";

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: 1228,
  WOO_WRITE_ALLOWLIST: [1228],
};

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, ...init });

function mockFetch(...responses: (Response | Error)[]) {
  const fn = vi.fn();
  for (const r of responses) {
    if (r instanceof Error) fn.mockRejectedValueOnce(r);
    else fn.mockResolvedValueOnce(r);
  }
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("client WooCommerce", () => {
  it("usa l'autenticazione Basic e l'URL corretto", async () => {
    const fetch = mockFetch(json({ ok: true }));
    await wooRequest("products/1", { query: { _fields: "id", skip: undefined } }, env);
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe("https://shop.test/wp-json/wc/v3/products/1?_fields=id");
    expect(init.headers.Authorization).toBe(`Basic ${btoa("ck_k:cs_s")}`);
    expect(init.redirect).toBe("manual");
  });

  it("ritenta le letture su errori temporanei", async () => {
    const fetch = mockFetch(new TypeError("rete"), json({}, { status: 503 }), json({ id: 1 }));
    const { data } = await wooRequest<{ id: number }>("products/1", {}, env);
    expect(data.id).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("non ritenta i POST (es. creazione ordine) per evitare doppioni", async () => {
    const fetch = mockFetch(json({}, { status: 503 }), json({ id: 1 }));
    await expect(wooRequest("orders", { method: "POST", body: {} }, env)).rejects.toThrow(WooError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("non ritenta gli errori definitivi e dà un messaggio chiaro", async () => {
    const fetch = mockFetch(
      json({ code: "woocommerce_rest_cannot_view", message: "No" }, { status: 401 }),
    );
    await expect(wooRequest("products", {}, env)).rejects.toThrow(/Chiavi WooCommerce non valide/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("segnala un redirect invece di perdere le credenziali", async () => {
    mockFetch(
      new Response(null, { status: 301, headers: { location: "https://www.shop.test/x" } }),
    );
    await expect(wooRequest("products", {}, env)).rejects.toThrow(
      /redirect verso https:\/\/www\.shop\.test/,
    );
  });

  it("legge tutte le pagine", async () => {
    const fetch = mockFetch(
      json([{ id: 1 }, { id: 2 }], { headers: { "x-wp-totalpages": "2" } }),
      json([{ id: 3 }], { headers: { "x-wp-totalpages": "2" } }),
    );
    const all = await wooGetAll<{ id: number }>("products", {}, env);
    expect(all.map((p) => p.id)).toEqual([1, 2, 3]);
    expect(String(fetch.mock.calls[1][0])).toContain("page=2");
    expect(String(fetch.mock.calls[0][0])).toContain("per_page=100");
  });

  it("blocca le scritture su prodotti fuori dall'allowlist senza chiamare WooCommerce", async () => {
    const fetch = mockFetch(json({}));
    await expect(
      batchUpdateProducts(
        [
          { id: 1228, meta_data: [] },
          { id: 58, meta_data: [] },
        ],
        env,
      ),
    ).rejects.toThrow(WooWriteBlockedError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("segnala gli errori dei singoli prodotti nel batch", async () => {
    mockFetch(json({ update: [{ id: 1228, error: { message: "Non valido" } }] }));
    await expect(batchUpdateProducts([{ id: 1228, meta_data: [] }], env)).rejects.toThrow(
      /#1228 fallito: Non valido/,
    );
  });
});
