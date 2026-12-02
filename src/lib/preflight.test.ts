import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import type { BrevoEnv, WooEnv } from "./env";
import { insertEvent } from "./events-repo";
import { getPreflight, runPreflight, type PreflightCheck } from "./preflight";
import { isoDateInRome } from "./time";
import type { WooProduct } from "./woo/types";

const woo: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: null,
  WOO_WRITE_ALLOWLIST: [],
};
const brevo: BrevoEnv = {
  BREVO_API_KEY: "xkeysib-abcdefghij",
  BREVO_LIST_ID: 6,
  BREVO_ATTR_FIRSTNAME: "FIRSTNAME",
  BREVO_ATTR_LASTNAME: "LASTNAME",
  BREVO_ATTR_EVENT: "EVENTO",
};

const product = (over: Partial<WooProduct> = {}): WooProduct => ({
  id: 1,
  name: "Ambra",
  status: "publish",
  type: "simple",
  price: "24",
  regular_price: "24",
  sale_price: "",
  on_sale: false,
  manage_stock: true,
  stock_quantity: 10,
  stock_status: "instock",
  categories: [],
  images: [],
  meta_data: [],
  ...over,
});

const hook = (id: number, topic: string, status: string) => ({
  id,
  name: topic,
  status,
  topic,
  delivery_url: "https://cassa.test/api/webhooks/woo",
});

interface Fake {
  wooDown?: boolean;
  products?: WooProduct[];
  webhooks?: ReturnType<typeof hook>[];
  brevoStatus?: number;
}

async function setup(fake: Fake = {}, eventDate = isoDateInRome()) {
  const webhooks = fake.webhooks ?? [
    hook(1, "order.created", "active"),
    hook(2, "order.updated", "active"),
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string, init: RequestInit = {}) => {
      const u = new URL(String(url));
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), { status, headers: { "x-wp-totalpages": "1" } });
      if (u.host === "api.brevo.com") {
        const status = fake.brevoStatus ?? 200;
        return json(status === 200 ? { id: 6, name: "Cerapersa - WooCommerce" } : {}, status);
      }
      if (fake.wooDown) throw new TypeError("fetch failed");
      const path = u.pathname.replace("/wp-json/wc/v3/", "");
      if (path === "products") return json(fake.products ?? [product()]);
      if (path === "webhooks") return json(webhooks);
      if (path.startsWith("webhooks/") && init.method === "PUT") return json({});
      return json({}, 404);
    }),
  );
  const db = createTestDb();
  const event = { id: "e1", name: "Beauty Garden", date: eventDate };
  await insertEvent(db, { ...event, location: null, status: "active" });
  return { db, event };
}

const byId = (checks: PreflightCheck[]) => Object.fromEntries(checks.map((c) => [c.id, c]));

afterEach(() => vi.unstubAllGlobals());

describe("prova generale", () => {
  it("tutto a posto: ogni controllo ok, risultato salvato", async () => {
    const { db, event } = await setup();
    const res = await runPreflight(db, { woo, brevo: () => brevo }, event);
    expect(res.checks.map((c) => [c.id, c.status])).toEqual([
      ["woo", "ok"],
      ["catalog", "ok"],
      ["webhooks", "ok"],
      ["db", "ok"],
      ["brevo", "ok"],
      ["date", "ok"],
    ]);
    expect(byId(res.checks).brevo.detail).toContain("Cerapersa - WooCommerce");
    expect(byId(res.checks).catalog.detail).toBe("1 prodotti in cassa");
    expect(await getPreflight(db, "e1")).toEqual(res);
  });

  it("WooCommerce irraggiungibile: errore per sito e prodotti, avviso per gli ordini", async () => {
    const { db, event } = await setup({ wooDown: true });
    const c = byId((await runPreflight(db, { woo, brevo: () => brevo }, event)).checks);
    expect(c.woo.status).toBe("error");
    expect(c.woo.fix).toMatch(/non si può vendere/);
    expect(c.catalog.status).toBe("error");
    expect(c.webhooks.status).toBe("warn");
    expect(c.db.status).toBe("ok");
    expect(c.brevo.status).toBe("ok");
  });

  it("webhook disattivato: riattivato durante la prova", async () => {
    const { db, event } = await setup({
      webhooks: [hook(1, "order.created", "disabled"), hook(2, "order.updated", "active")],
    });
    const c = byId((await runPreflight(db, { woo, brevo: () => brevo }, event)).checks);
    expect(c.webhooks).toMatchObject({
      status: "ok",
      detail: expect.stringMatching(/riattivati ora/),
    });
  });

  it("Brevo: chiave non valida → avviso; spento o configurato male → indicato", async () => {
    const bad = await setup({ brevoStatus: 401 });
    const c = byId((await runPreflight(bad.db, { woo, brevo: () => brevo }, bad.event)).checks);
    expect(c.brevo).toMatchObject({ status: "warn", detail: "Chiave API non valida o revocata" });

    const off = await setup();
    const c2 = byId((await runPreflight(off.db, { woo, brevo: () => null }, off.event)).checks);
    expect(c2.brevo).toMatchObject({ status: "ok", detail: expect.stringMatching(/spento/) });

    const broken = await setup();
    const c3 = byId(
      (
        await runPreflight(
          broken.db,
          {
            woo,
            brevo: () => {
              throw new Error("BREVO_API_KEY: chiave API non valida");
            },
          },
          broken.event,
        )
      ).checks,
    );
    expect(c3.brevo.status).toBe("warn");
  });

  it("prodotti senza prezzo o con giacenza negativa: avviso con i nomi", async () => {
    const { db, event } = await setup({
      products: [
        product(),
        product({ id: 2, name: "Lavanda", price: "", regular_price: "" }),
        product({ id: 3, name: "Fico", stock_quantity: -2 }),
        product({ id: 4, name: "Gelsomino", price: "0", regular_price: "0" }),
      ],
    });
    const c = byId((await runPreflight(db, { woo, brevo: () => brevo }, event)).checks);
    expect(c.catalog.status).toBe("warn");
    expect(c.catalog.detail).toContain("Senza prezzo, non compaiono in cassa: Lavanda");
    expect(c.catalog.detail).toContain("a prezzo 0 €: Gelsomino");
    expect(c.catalog.detail).toContain("giacenza negativa: Fico");
  });

  it("data dell'evento: futura va bene (preparazione), passata è un avviso", async () => {
    const future = await setup({}, "2099-12-06");
    const c = byId(
      (await runPreflight(future.db, { woo, brevo: () => brevo }, future.event)).checks,
    );
    expect(c.date).toMatchObject({ status: "ok", detail: expect.stringMatching(/mattina/) });

    const past = await setup({}, "2020-12-06");
    const c2 = byId((await runPreflight(past.db, { woo, brevo: () => brevo }, past.event)).checks);
    expect(c2.date).toMatchObject({ status: "warn", detail: expect.stringMatching(/già passata/) });
  });
});

describe("carico fatto", () => {
  it("serve almeno un pezzo al banco, oppure una vendita già registrata", async () => {
    const { hasEventLoad, setEventStock } = await import("./event-stock-repo");
    const { db } = await setup();
    expect(await hasEventLoad(db, "e1")).toBe(false);
    await setEventStock(db, "e1", [{ id: 1, qty: 0 }]);
    expect(await hasEventLoad(db, "e1")).toBe(false);
    await setEventStock(db, "e1", [{ id: 1, qty: 3 }]);
    expect(await hasEventLoad(db, "e1")).toBe(true);
    await setEventStock(db, "e1", [{ id: 1, qty: 0 }]);
    db.raw
      .prepare(
        `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents, discount_cents, total_cents, stock_plan)
         VALUES ('s1', 'e1', 'Beauty Garden', '2026-12-01T10:00:00Z', 'contanti', 2400, 0, 2400, '{}')`,
      )
      .run();
    expect(await hasEventLoad(db, "e1")).toBe(true);
  });
});
