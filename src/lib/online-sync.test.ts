import { afterEach, describe, expect, it, vi } from "vitest";
import { openAlerts } from "./alerts-repo";
import { createTestDb } from "./db/sqlite-test";
import type { WooEnv } from "./env";
import { setEventStock } from "./event-stock-repo";
import { insertEvent } from "./events-repo";
import { handleOnlineOrder } from "./online-service";
import {
  checkWebhooks,
  getOnlineStatus,
  ORDERS_INTERVAL_MS,
  runOnlineChecks,
  SETTLE_MS,
  STALE_MS,
  syncOnlineOrders,
} from "./online-sync";
import { claimTurn } from "./sync-state";
import { listSystemLog } from "./system-log";
import type { WooOrder, WooProduct } from "./woo/types";

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: null,
  WOO_WRITE_ALLOWLIST: [],
};

const product: WooProduct = {
  id: 1,
  name: "Ambra",
  status: "publish",
  type: "simple",
  price: "24",
  regular_price: "24",
  sale_price: "",
  on_sale: false,
  manage_stock: true,
  // giacenza totale già scalata dall'ordine: a casa non c'era niente
  stock_quantity: 2,
  stock_status: "instock",
  categories: [],
  images: [],
  meta_data: [],
};

const order = (over: Partial<WooOrder> = {}): WooOrder => ({
  id: 2481,
  number: "2481",
  status: "processing",
  date_created: "",
  date_created_gmt: "",
  total: "48.00",
  payment_method: "stripe",
  payment_method_title: "Carta",
  meta_data: [],
  billing: { first_name: "Giulia", last_name: "Rossi" },
  line_items: [{ product_id: 1, quantity: 2 }],
  ...over,
});

const hook = (id: number, topic: string, status: string, path = "/api/webhooks/woo") => ({
  id,
  name: `Cassa – ${topic}`,
  status,
  topic,
  delivery_url: `https://cassa.test${path}`,
});

interface Fake {
  orders: WooOrder[];
  webhooks: ReturnType<typeof hook>[];
  failOrders?: boolean;
}

async function setup(fake: Fake, opts: { event?: boolean } = {}) {
  const calls: { method: string; path: string; query: URLSearchParams; body?: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string, init: RequestInit = {}) => {
      const u = new URL(String(url));
      const path = u.pathname.replace("/wp-json/wc/v3/", "");
      const method = init.method ?? "GET";
      calls.push({
        method,
        path,
        query: u.searchParams,
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      });
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), { status, headers: { "x-wp-totalpages": "1" } });
      if (path === "orders") {
        return fake.failOrders
          ? json({ code: "x", message: "Errore del server" }, 404)
          : json(fake.orders);
      }
      if (path === "products") return json([product]);
      if (path === "webhooks") return json(fake.webhooks);
      if (path.startsWith("webhooks/") && method === "PUT") {
        const id = Number(path.split("/")[1]);
        const h = fake.webhooks.find((w) => w.id === id)!;
        h.status = "active";
        return json(h);
      }
      return json({}, 404);
    }),
  );
  const db = createTestDb();
  if (opts.event !== false) {
    await insertEvent(db, {
      id: "e1",
      name: "Beauty Garden",
      date: "2026-12-06",
      location: null,
      status: "active",
    });
    await setEventStock(db, "e1", [{ id: 1, qty: 4 }]);
  }
  const eventStock = () =>
    (db.raw.prepare("SELECT qty FROM event_stock WHERE product_id = 1").get() as { qty: number })
      .qty;
  return { db, calls, eventStock };
}

// Il controllo lascia al webhook gli ordini dell'ultimo minuto: si simula "più tardi"
const later = (min: number) => Date.now() + min * 60_000;

afterEach(() => vi.unstubAllGlobals());

describe("turno dei controlli periodici", () => {
  it("lo prende solo il primo, finché non passa l'intervallo", async () => {
    const db = createTestDb();
    const t = 1_000_000;
    expect(await claimTurn(db, "x", 90_000, t)).toBe(true);
    expect(await claimTurn(db, "x", 90_000, t + 1_000)).toBe(false);
    expect(await claimTurn(db, "x", 90_000, t + 90_000)).toBe(true);
  });
});

describe("recupero degli ordini online", () => {
  it("un ordine perso dal webhook viene recuperato: pezzi dal banco e avviso", async () => {
    const t = await setup({ orders: [order()], webhooks: [] });
    const res = await syncOnlineOrders(t.db, env, later(5));
    expect(res).toEqual({ checked: 1, outcomes: { applied: 1 } });
    expect(t.eventStock()).toBe(2);
    expect(await openAlerts(t.db, "e1")).toMatchObject([
      { order_number: "2481", qty: 2, kind: "set_aside" },
    ]);
    // nel registro: il webhook non l'aveva portato
    expect(await listSystemLog(t.db, { source: "ordini" })).toMatchObject([
      {
        level: "warn",
        message: expect.stringMatching(/n\. 2481 recuperato.*webhook non era arrivato/),
      },
    ]);
  });

  it("un ordine già arrivato col webhook non viene preso due volte", async () => {
    const t = await setup({ orders: [order()], webhooks: [] });
    await handleOnlineOrder(order(), t.db, env);
    const res = await syncOnlineOrders(t.db, env, later(5));
    expect(res?.outcomes).toEqual({ already: 1 });
    expect(t.eventStock()).toBe(2);
    expect(await openAlerts(t.db, "e1")).toHaveLength(1);
  });

  it("recupera anche l'annullamento: pezzi rimessi al banco", async () => {
    const fake: Fake = { orders: [order()], webhooks: [] };
    const t = await setup(fake);
    await handleOnlineOrder(order(), t.db, env);
    // poi l'ordine viene annullato, ma il webhook "ordine aggiornato" non arriva
    fake.orders = [order({ status: "cancelled" })];
    const res = await syncOnlineOrders(t.db, env, later(5));
    expect(res?.outcomes).toEqual({ reverted: 1 });
    expect(t.eventStock()).toBe(4);
  });

  it("cerca solo ordini modificati dopo l'attivazione e fino a un minuto fa", async () => {
    const t = await setup({ orders: [], webhooks: [] });
    const now = later(30);
    await syncOnlineOrders(t.db, env, now);
    const q = t.calls.find((c) => c.path === "orders")!.query;
    const activated = (
      t.db.raw.prepare("SELECT activated_at FROM events WHERE id = 'e1'").get() as {
        activated_at: string;
      }
    ).activated_at;
    expect(q.get("modified_after")).toBe(activated.slice(0, 19));
    expect(q.get("modified_before")).toBe(new Date(now - SETTLE_MS).toISOString().slice(0, 19));
    expect(q.get("dates_are_gmt")).toBe("true");

    // il giro dopo riparte dall'ultimo controllo (meno la sovrapposizione), non dall'attivazione
    t.calls.length = 0;
    await syncOnlineOrders(t.db, env, now + 10 * 60_000);
    const q2 = t.calls.find((c) => c.path === "orders")!.query;
    expect(q2.get("modified_after")).toBe(
      new Date(now - SETTLE_MS - 5 * 60_000).toISOString().slice(0, 19),
    );
  });

  it("senza evento attivo non legge WooCommerce", async () => {
    const t = await setup({ orders: [order()], webhooks: [] }, { event: false });
    expect(await syncOnlineOrders(t.db, env, later(5))).toBeNull();
    expect(t.calls).toEqual([]);
  });
});

describe("controllo dei webhook", () => {
  it("riattiva un webhook disattivato da WooCommerce", async () => {
    const fake = {
      orders: [],
      webhooks: [hook(1, "order.created", "disabled"), hook(2, "order.updated", "active")],
    };
    const t = await setup(fake);
    const status = await checkWebhooks(t.db, env);
    expect(t.calls.filter((c) => c.method === "PUT")).toMatchObject([
      { path: "webhooks/1", body: { status: "active" } },
    ]);
    expect(status).toMatchObject({ ok: true, problem: null, reactivated: ["Ordine creato"] });
    expect(fake.webhooks[0].status).toBe("active");
    expect(await listSystemLog(t.db, { source: "webhook" })).toMatchObject([
      { level: "warn", message: expect.stringMatching(/Ordine creato.*riattivato/) },
    ]);
  });

  it("tutto attivo: nessuna scrittura", async () => {
    const t = await setup({
      orders: [],
      webhooks: [hook(1, "order.created", "active"), hook(2, "order.updated", "active")],
    });
    expect(await checkWebhooks(t.db, env)).toMatchObject({ ok: true, reactivated: [] });
    expect(t.calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("webhook mancante (o di un altro indirizzo): segnalato", async () => {
    const t = await setup({
      orders: [],
      webhooks: [
        hook(1, "order.created", "active"),
        hook(2, "order.updated", "active", "/altro/indirizzo"),
      ],
    });
    const status = await checkWebhooks(t.db, env);
    expect(status.ok).toBe(false);
    expect(status.problem).toContain("Ordine aggiornato");
  });
});

describe("controlli periodici dalla cassa", () => {
  it("al massimo uno ogni intervallo, e segnala se WooCommerce non risponde da troppo", async () => {
    const t = await setup({
      orders: [],
      webhooks: [hook(1, "order.created", "active"), hook(2, "order.updated", "active")],
      failOrders: true,
    });
    const now = later(20);
    expect(await runOnlineChecks(t.db, env, now)).toBe(false);
    const ordersCalls = () => t.calls.filter((c) => c.path === "orders").length;
    expect(ordersCalls()).toBe(1);

    await runOnlineChecks(t.db, env, now + 1_000);
    expect(ordersCalls()).toBe(1);

    const status = await getOnlineStatus(t.db, now + STALE_MS);
    expect(status.ordersError?.message).toBeTruthy();
    expect(status.warning).toMatch(/^Non riesco a controllare gli ordini online/);
    expect(status.webhooks?.ok).toBe(true);
  });

  it("dopo un controllo riuscito l'avviso sparisce e il catalogo va rifatto se è cambiato il banco", async () => {
    const fake: Fake = { orders: [order()], webhooks: [], failOrders: true };
    const t = await setup(fake);
    const now = later(20);
    await runOnlineChecks(t.db, env, now);
    fake.failOrders = false;
    expect(await runOnlineChecks(t.db, env, now + ORDERS_INTERVAL_MS)).toBe(true);
    const status = await getOnlineStatus(t.db, now + ORDERS_INTERVAL_MS + STALE_MS);
    expect(status.warning).toBeNull();
    expect(status.ordersCheckedAt).not.toBeNull();
    expect(t.eventStock()).toBe(2);
  });
});
