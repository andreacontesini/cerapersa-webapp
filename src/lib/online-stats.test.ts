import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import type { WooEnv } from "./env";
import {
  getOnlineStats,
  ONLINE_STATS_TTL_MS,
  onlineYears,
  orderNetCents,
  parseOrder,
  refreshOnlineStats,
  type WooOrderSummary,
} from "./online-stats";

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: null,
  WOO_WRITE_ALLOWLIST: [],
};

const order = (over: Partial<WooOrderSummary> = {}): WooOrderSummary => ({
  id: 1,
  number: "100",
  status: "completed",
  date_created: "2025-03-10T10:00:00",
  total: "30.00",
  shipping_total: "5.00",
  total_tax: "0.00",
  refunds: [],
  billing: { first_name: "Anna", last_name: "Bianchi" },
  ...over,
});

/** WooCommerce finto: ordini per anno (dal parametro "after"); registra le richieste. */
function fakeOrders(byYear: Record<number, WooOrderSummary[]>) {
  const calls: URL[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string) => {
      const u = new URL(String(url));
      calls.push(u);
      const year = Number(u.searchParams.get("after")?.slice(0, 4));
      return new Response(JSON.stringify(byYear[year] ?? []), {
        status: 200,
        headers: { "x-wp-totalpages": "1" },
      });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("negozio online nelle statistiche", () => {
  it("anni dal primo del negozio a quello in corso", () => {
    expect(onlineYears("2026-12-03")).toEqual([2026, 2025, 2024]);
  });

  it("incassato dell'ordine: totale − spedizione − tasse − rimborsi", () => {
    const o = parseOrder(order({ refunds: [{ total: "-10.50" }] }));
    expect(o).toMatchObject({
      number: "100",
      totalCents: 3000,
      shippingCents: 500,
      refundedCents: 1050,
      customer: "Anna Bianchi",
    });
    expect(orderNetCents(o)).toBe(1450);
    expect(parseOrder(order({ billing: { first_name: " ", last_name: "" } })).customer).toBeNull();
  });

  it("tiene sconto (già escluso dal totale) e metodo di pagamento", () => {
    const o = parseOrder(order({ discount_total: "4.00", payment_method_title: "PayPal" }));
    expect(o).toMatchObject({ discountCents: 400, paymentMethod: "PayPal" });
    expect(orderNetCents(o)).toBe(3000 - 500);
  });

  it("chiede solo gli ordini pagati, per anno, e salva elenco e totali", async () => {
    const db = createTestDb();
    const calls = fakeOrders({
      2025: [
        order({ id: 1, number: "101", date_created: "2025-02-01T09:00:00" }),
        order({
          id: 2,
          number: "102",
          date_created: "2025-05-01T09:00:00",
          shipping_total: "0.00",
        }),
      ],
      2026: [order({ id: 3, number: "200", date_created: "2026-01-05T09:00:00" })],
    });
    const years = await refreshOnlineStats(db, env, [2026, 2025, 2024], 1000);
    expect(years).toEqual([
      { year: 2026, grossCents: 2500, ordersCount: 1 },
      { year: 2025, grossCents: 5500, ordersCount: 2 },
      { year: 2024, grossCents: 0, ordersCount: 0 },
    ]);
    expect(calls[0].searchParams.get("status")).toBe("processing,completed,on-hold,refunded");

    const stats = await getOnlineStats(db, { today: "2026-12-03", now: 1000 });
    expect(stats.needsRefresh).toBe(false);
    expect(stats.fetchedAt).toBe(1000);
    expect(stats.orders[2025].map((o) => o.number)).toEqual(["102", "101"]);

    // Un ordine sparito (annullato) non resta nella copia al rinnovo
    fakeOrders({ 2025: [order({ id: 2, number: "102" })] });
    await refreshOnlineStats(db, env, [2025], 2000);
    expect(
      (await getOnlineStats(db, { today: "2025-12-01", now: 2000 })).orders[2025],
    ).toHaveLength(1);
  });

  it("chiede il rinnovo senza copia, con un anno mancante o dopo una settimana", async () => {
    const db = createTestDb();
    expect((await getOnlineStats(db, { today: "2026-12-03", now: 1 })).needsRefresh).toBe(true);
    fakeOrders({});
    await refreshOnlineStats(db, env, [2026, 2025, 2024], 1000);
    const at = (now: number, today = "2026-12-03") => getOnlineStats(db, { today, now });
    expect((await at(1000 + ONLINE_STATS_TTL_MS - 1)).needsRefresh).toBe(false);
    expect((await at(1000 + ONLINE_STATS_TTL_MS + 1)).needsRefresh).toBe(true);
    // Anno nuovo: manca la copia del 2027
    expect((await at(2000, "2027-01-02")).needsRefresh).toBe(true);
  });
});
