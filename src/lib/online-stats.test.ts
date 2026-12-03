import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import type { WooEnv } from "./env";
import { getOnlineStats, ONLINE_STATS_TTL_MS, onlineYears, parseSalesReport } from "./online-stats";

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: null,
  WOO_WRITE_ALLOWLIST: [],
};

/** WooCommerce finto: reports/sales con le vendite nette per anno. */
function fakeReports(byYear: Record<number, [string, number]>) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string) => {
      const u = new URL(String(url));
      calls.push(`${u.pathname} ${u.searchParams.get("date_min")}`);
      const year = Number(u.searchParams.get("date_min")?.slice(0, 4));
      const [net, orders] = byYear[year] ?? ["0.00", 0];
      return new Response(JSON.stringify([{ net_sales: net, total_orders: orders }]), {
        status: 200,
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

  it("legge le vendite nette e il numero di ordini", () => {
    expect(parseSalesReport(2025, [{ net_sales: "949.98", total_orders: 23 }])).toEqual({
      year: 2025,
      grossCents: 94998,
      ordersCount: 23,
    });
    expect(parseSalesReport(2023, [])).toEqual({ year: 2023, grossCents: 0, ordersCount: 0 });
  });

  it("senza copia chiede a WooCommerce; poi usa la copia e la rinnova dopo una settimana", async () => {
    const db = createTestDb();
    const calls = fakeReports({ 2024: ["10.00", 1], 2025: ["20.50", 2], 2026: ["5.00", 1] });
    const now = 1_000_000;
    const first = await getOnlineStats(db, env, { today: "2026-12-03", now });
    expect(first.error).toBeNull();
    expect(first.years).toEqual([
      { year: 2026, grossCents: 500, ordersCount: 1 },
      { year: 2025, grossCents: 2050, ordersCount: 2 },
      { year: 2024, grossCents: 1000, ordersCount: 1 },
    ]);
    expect(calls).toHaveLength(3);

    // Entro la settimana: solo la copia, nessuna chiamata
    const background = vi.fn();
    const again = await getOnlineStats(db, env, {
      today: "2026-12-03",
      now: now + ONLINE_STATS_TTL_MS - 1,
      background,
    });
    expect(again.years).toEqual(first.years);
    expect(calls).toHaveLength(3);
    expect(background).not.toHaveBeenCalled();

    // Dopo una settimana: la copia si mostra e si rinnova dopo la risposta
    await getOnlineStats(db, env, {
      today: "2026-12-03",
      now: now + ONLINE_STATS_TTL_MS + 1,
      background,
    });
    expect(background).toHaveBeenCalledTimes(1);
  });

  it("anno nuovo senza copia e WooCommerce irraggiungibile: mostra quello che c'è e l'errore", async () => {
    const db = createTestDb();
    fakeReports({ 2025: ["20.00", 2] });
    await getOnlineStats(db, env, { today: "2025-06-01", now: 1 });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("rete assente");
      }),
    );
    const res = await getOnlineStats(db, env, { today: "2026-01-02", now: 2 });
    expect(res.error).not.toBeNull();
    expect(res.years.map((y) => y.year)).toEqual([2025, 2024]);
  });
});
