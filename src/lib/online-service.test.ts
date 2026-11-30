import { afterEach, describe, expect, it, vi } from "vitest";
import { markAlertHandled, openAlerts } from "./alerts-repo";
import { createTestDb } from "./db/sqlite-test";
import type { WooEnv } from "./env";
import { setEventStock } from "./event-stock-repo";
import { insertEvent } from "./events-repo";
import { handleOnlineOrder } from "./online-service";
import type { WooOrder, WooProduct } from "./woo/types";

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: null,
  WOO_WRITE_ALLOWLIST: [],
};
const EVENT = { id: "e1", name: "Beauty Garden", date: "2026-11-30" };

/**
 * Scenario: Ambra con giacenza totale già scalata dall'ordine online (WooCommerce),
 * pezzi al banco su D1. WooCommerce viene solo letto.
 */
async function setup(opts: { totalAfter: number; eventStock: number; event?: boolean }) {
  const products: WooProduct[] = [
    {
      id: 1,
      name: "Ambra",
      status: "publish",
      type: "simple",
      price: "24",
      regular_price: "24",
      sale_price: "",
      on_sale: false,
      manage_stock: true,
      stock_quantity: opts.totalAfter,
      stock_status: "instock",
      categories: [],
      images: [],
      meta_data: [],
    },
  ];
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string, init: RequestInit = {}) => {
      calls.push(
        `${init.method ?? "GET"} ${new URL(String(url)).pathname.replace("/wp-json/wc/v3/", "")}`,
      );
      return new Response(JSON.stringify(products), { headers: { "x-wp-totalpages": "1" } });
    }),
  );
  const db = createTestDb();
  if (opts.event !== false) {
    await insertEvent(db, { ...EVENT, location: null, status: "active" });
    await setEventStock(db, EVENT.id, [{ id: 1, qty: opts.eventStock }]);
  }
  const eventStock = () =>
    (
      db.raw.prepare("SELECT qty FROM event_stock WHERE product_id = 1").get() as
        { qty: number } | undefined
    )?.qty;
  return { db, calls, eventStock };
}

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

afterEach(() => vi.unstubAllGlobals());

describe("ordini online durante l'evento", () => {
  it("se a casa ce n'erano abbastanza non tocca il banco", async () => {
    const t = await setup({ totalAfter: 10, eventStock: 3 });
    expect(await handleOnlineOrder(order(), t.db, env)).toBe("nothing-to-take");
    expect(t.eventStock()).toBe(3);
    expect(await openAlerts(t.db, "e1")).toEqual([]);
  });

  it("se a casa non bastavano, prende dal banco e crea l'avviso, senza scrivere su WooCommerce", async () => {
    // totale 2 dopo l'ordine, banco 4 → a casa prima 0 → 2 pezzi dal banco
    const t = await setup({ totalAfter: 2, eventStock: 4 });
    expect(await handleOnlineOrder(order(), t.db, env)).toBe("applied");
    expect(t.eventStock()).toBe(2);
    expect(t.calls.every((c) => c.startsWith("GET"))).toBe(true);
    expect(await openAlerts(t.db, "e1")).toMatchObject([
      {
        order_number: "2481",
        customer_name: "Giulia R.",
        product_name: "Ambra",
        qty: 2,
        kind: "set_aside",
      },
    ]);
  });

  it("la stessa notifica ripetuta non prende due volte dal banco", async () => {
    const t = await setup({ totalAfter: 2, eventStock: 4 });
    await handleOnlineOrder(order(), t.db, env);
    expect(await handleOnlineOrder(order({ status: "completed" }), t.db, env)).toBe("already");
    expect(t.eventStock()).toBe(2);
    expect(await openAlerts(t.db, "e1")).toHaveLength(1);
  });

  it("ignora gli ordini non ancora pagati e quelli senza evento attivo", async () => {
    const t = await setup({ totalAfter: 2, eventStock: 4 });
    expect(await handleOnlineOrder(order({ status: "pending" }), t.db, env)).toBe("ignored-status");
    const none = await setup({ totalAfter: 2, eventStock: 4, event: false });
    expect(await handleOnlineOrder(order(), none.db, env)).toBe("no-event");
  });

  it("ordine annullato prima di mettere da parte: pezzi di nuovo al banco, avviso chiuso", async () => {
    const t = await setup({ totalAfter: 2, eventStock: 4 });
    await handleOnlineOrder(order(), t.db, env);
    expect(await handleOnlineOrder(order({ status: "cancelled" }), t.db, env)).toBe("reverted");
    expect(t.eventStock()).toBe(4);
    expect(await openAlerts(t.db, "e1")).toEqual([]);
    expect(await handleOnlineOrder(order({ status: "refunded" }), t.db, env)).toBe("already");
  });

  it("ordine annullato dopo aver messo da parte: avviso per rimettere al banco", async () => {
    const t = await setup({ totalAfter: 2, eventStock: 4 });
    await handleOnlineOrder(order(), t.db, env);
    const [alert] = await openAlerts(t.db, "e1");
    await markAlertHandled(t.db, alert.id);
    await handleOnlineOrder(order({ status: "cancelled" }), t.db, env);
    expect(t.eventStock()).toBe(4);
    expect(await openAlerts(t.db, "e1")).toMatchObject([
      { kind: "return", qty: 2, product_name: "Ambra" },
    ]);
  });

  it("annullamento di un ordine mai elaborato: nessuna azione", async () => {
    const t = await setup({ totalAfter: 2, eventStock: 4 });
    expect(await handleOnlineOrder(order({ status: "cancelled" }), t.db, env)).toBe("not-tracked");
  });
});
