import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import type { WooEnv } from "./env";
import { getActiveEvent, getEventStock } from "./event-stock-repo";
import { loadPosSnapshot } from "./events";
import type { WooProduct } from "./woo/types";

vi.mock("./db/server", () => ({ getDb: vi.fn() }));

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: 1228,
  WOO_WRITE_ALLOWLIST: [1228],
};
const EVENT = { id: "3e30c8c8", name: "Beauty Garden", date: "2026-11-30" };

afterEach(() => vi.unstubAllGlobals());

describe("passaggio dal vecchio formato (metadati dei prodotti) a D1", () => {
  it("importa evento e pezzi al banco, poi ripulisce i prodotti", async () => {
    const products: WooProduct[] = [
      {
        id: 1228,
        name: "Prodotto di test cassa",
        status: "publish",
        type: "simple",
        price: "18",
        regular_price: "32",
        sale_price: "18",
        on_sale: true,
        manage_stock: true,
        stock_quantity: 42,
        stock_status: "instock",
        categories: [],
        images: [],
        meta_data: [
          { key: "_cp_event_stock", value: "8" },
          { key: "_cp_event", value: EVENT },
        ],
      },
    ];
    const batches: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: URL | string, init: RequestInit = {}) => {
        if (init.method === "POST") {
          const body = JSON.parse(String(init.body));
          batches.push(body);
          for (const up of body.update) products[0].meta_data = up.meta_data;
          return new Response(JSON.stringify({ update: body.update }));
        }
        return new Response(JSON.stringify(products), { headers: { "x-wp-totalpages": "1" } });
      }),
    );
    const db = createTestDb();
    const snap = await loadPosSnapshot(env, db);
    expect(snap.event).toEqual({ status: "active", event: EVENT });
    expect(snap.products[0]).toMatchObject({
      id: 1228,
      stockTotal: 42,
      eventStock: 8,
      homeStock: 34,
    });
    expect(await getActiveEvent(db)).toEqual(EVENT);
    expect([...(await getEventStock(db, EVENT.id))]).toEqual([[1228, 8]]);
    expect(batches).toHaveLength(1); // metadati svuotati

    // Seconda lettura: niente più da importare
    await loadPosSnapshot(env, db);
    expect(batches).toHaveLength(1);
  });
});
