import { afterEach, describe, expect, it, vi } from "vitest";
import { markAlertHandled, openAlerts } from "./alerts-repo";
import { createTestDb } from "./db/sqlite-test";
import type { WooEnv } from "./env";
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

/** Ambra: totale (già scalato dall'ordine online) e pezzi al banco. */
function fakeWoo(opts: { totalAfter: number; eventStock: number; event?: boolean }) {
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
      meta_data: [
        { key: "_cp_event_stock", value: String(opts.eventStock) },
        ...(opts.event === false ? [] : [{ key: "_cp_event", value: EVENT }]),
      ],
    },
  ];
  const calls: string[] = [];
  const json = (b: unknown) =>
    new Response(JSON.stringify(b), { headers: { "x-wp-totalpages": "1" } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string, init: RequestInit = {}) => {
      const key = `${init.method ?? "GET"} ${new URL(String(url)).pathname.replace("/wp-json/wc/v3/", "")}`;
      calls.push(key);
      if (key === "GET products") return json(products);
      const body = JSON.parse(String(init.body));
      for (const up of body.update) {
        const p = products.find((x) => x.id === up.id)!;
        for (const m of up.meta_data ?? [])
          p.meta_data = [...p.meta_data.filter((x) => x.key !== m.key), m];
      }
      return json({ update: body.update });
    }),
  );
  return {
    calls,
    eventStock: () => products[0].meta_data.find((m) => m.key === "_cp_event_stock")?.value,
  };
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
    const woo = fakeWoo({ totalAfter: 10, eventStock: 3 });
    const db = createTestDb();
    expect(await handleOnlineOrder(order(), db, env)).toBe("nothing-to-take");
    expect(woo.calls).not.toContain("POST products/batch");
    expect(await openAlerts(db, "e1")).toEqual([]);
  });

  it("se a casa non bastavano, prende dal banco e crea l'avviso", async () => {
    // totale 2 dopo l'ordine, banco 4 → a casa prima 0 → 2 pezzi dal banco
    const woo = fakeWoo({ totalAfter: 2, eventStock: 4 });
    const db = createTestDb();
    expect(await handleOnlineOrder(order(), db, env)).toBe("applied");
    expect(woo.eventStock()).toBe("2");
    const alerts = await openAlerts(db, "e1");
    expect(alerts).toMatchObject([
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
    const woo = fakeWoo({ totalAfter: 2, eventStock: 4 });
    const db = createTestDb();
    await handleOnlineOrder(order(), db, env);
    expect(await handleOnlineOrder(order({ status: "completed" }), db, env)).toBe("already");
    expect(woo.eventStock()).toBe("2");
    expect(await openAlerts(db, "e1")).toHaveLength(1);
  });

  it("ignora gli ordini non ancora pagati e quelli fuori evento", async () => {
    fakeWoo({ totalAfter: 2, eventStock: 4 });
    const db = createTestDb();
    expect(await handleOnlineOrder(order({ status: "pending" }), db, env)).toBe("ignored-status");
    fakeWoo({ totalAfter: 2, eventStock: 4, event: false });
    expect(await handleOnlineOrder(order(), db, env)).toBe("no-event");
  });

  it("ordine annullato prima di mettere da parte: pezzi di nuovo al banco, avviso chiuso", async () => {
    const woo = fakeWoo({ totalAfter: 2, eventStock: 4 });
    const db = createTestDb();
    await handleOnlineOrder(order(), db, env);
    expect(await handleOnlineOrder(order({ status: "cancelled" }), db, env)).toBe("reverted");
    expect(woo.eventStock()).toBe("4");
    expect(await openAlerts(db, "e1")).toEqual([]);
    expect(await handleOnlineOrder(order({ status: "refunded" }), db, env)).toBe("already");
  });

  it("ordine annullato dopo aver messo da parte: avviso per rimettere al banco", async () => {
    const woo = fakeWoo({ totalAfter: 2, eventStock: 4 });
    const db = createTestDb();
    await handleOnlineOrder(order(), db, env);
    const [alert] = await openAlerts(db, "e1");
    await markAlertHandled(db, alert.id);
    await handleOnlineOrder(order({ status: "cancelled" }), db, env);
    expect(woo.eventStock()).toBe("4");
    expect(await openAlerts(db, "e1")).toMatchObject([
      { kind: "return", qty: 2, product_name: "Ambra" },
    ]);
  });

  it("annullamento di un ordine mai elaborato: nessuna azione", async () => {
    fakeWoo({ totalAfter: 2, eventStock: 4 });
    expect(await handleOnlineOrder(order({ status: "cancelled" }), createTestDb(), env)).toBe(
      "not-tracked",
    );
  });
});
