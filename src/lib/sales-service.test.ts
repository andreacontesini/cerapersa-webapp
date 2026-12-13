import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import { addEventProduct } from "./event-products";
import { getEventStock, setEventStock } from "./event-stock-repo";
import { insertEvent } from "./events-repo";
import type { WooEnv } from "./env";
import type { SaleInput } from "./sale";
import { createFirstUser, createUser } from "./auth/users-repo";
import {
  getSale,
  listDirectSalesByYear,
  listSales,
  markPaid,
  setPayment,
  validSalesCount,
} from "./sales-repo";
import { cancelSale, registerSale } from "./sales-service";
import { StockBusyError, tryAcquire, withStockLock } from "./stock-lock";
import type { WooProduct } from "./woo/types";

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: null,
  WOO_WRITE_ALLOWLIST: [],
};
const EVENT = { id: "e1", name: "Beauty Garden", date: "2026-11-30" };

/** Database di prova con l'evento attivo e 3 Ambra al banco. */
async function seededDb() {
  const db = createTestDb();
  await insertEvent(db, { ...EVENT, location: null, status: "active" });
  await setEventStock(db, EVENT.id, [{ id: 1, qty: 3 }]);
  return db;
}
const eventStockOf = (db: ReturnType<typeof createTestDb>) =>
  String(
    (db.raw.prepare("SELECT qty FROM event_stock WHERE product_id = 1").get() as { qty: number })
      .qty,
  );

/** WooCommerce finto: solo lettura prodotti e batch; registra le chiamate. */
function fakeWoo() {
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
      stock_quantity: 5,
      stock_status: "instock",
      categories: [],
      images: [],
      meta_data: [],
    },
  ];
  const calls: string[] = [];
  let failBatch = 0;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "x-wp-totalpages": "1" } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string, init: RequestInit = {}) => {
      const u = new URL(String(url));
      const key = `${init.method ?? "GET"} ${u.pathname.replace("/wp-json/wc/v3/", "")}`;
      calls.push(key);
      if (key === "GET products") return json(products);
      if (key === "POST products/batch") {
        if (failBatch > 0) {
          failBatch--;
          return json({ message: "errore simulato" }, 500);
        }
        const body = JSON.parse(String(init.body));
        for (const up of body.update) {
          const p = products.find((x) => x.id === up.id)!;
          if (up.stock_quantity !== undefined) p.stock_quantity = up.stock_quantity;
          for (const m of up.meta_data ?? []) {
            p.meta_data = [...p.meta_data.filter((x) => x.key !== m.key), m];
          }
        }
        return json({ update: body.update });
      }
      return json({ message: `non gestito: ${key}` }, 404);
    }),
  );
  return {
    products,
    calls,
    failBatchTimes: (n: number) => {
      failBatch = n;
    },
    stock: () => products[0].stock_quantity,
  };
}

const sale = (over: Partial<SaleInput> = {}): SaleInput => ({
  saleId: "6f1c2a52-6a3f-4c41-9d0f-2b8f5b3c9a10",
  channel: "mercatino",
  eventId: "e1",
  payment: "contanti",
  customerEmail: "",
  customerFirstName: "",
  customerLastName: "",
  cashReceivedCents: 5000,
  expectedTotalCents: 4800,
  payLater: false,
  lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 2, discount: null }],
  ...over,
});

afterEach(() => vi.unstubAllGlobals());

describe("vendita diretta (a mercatino spento)", () => {
  const direct = (over: Partial<SaleInput> = {}) =>
    sale({
      channel: "diretta",
      eventId: "diretta",
      payment: "paypal",
      cashReceivedCents: null,
      ...over,
    });

  it("scala solo la giacenza WooCommerce, anche oltre i pezzi al banco, con data scelta", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    // nessun evento attivo: la giacenza totale è 5, le Ambra al banco non contano
    const res = await registerSale(
      direct({
        soldOn: "2026-01-15",
        expectedTotalCents: 9600,
        lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 4, discount: null }],
      }),
      db,
      env,
    );
    expect(res).toMatchObject({
      saleNumber: 1,
      totalCents: 9600,
      stockPlan: { "1": { stock: 1 } },
    });
    expect(woo.stock()).toBe(1);
    const [row] = await listSales(db, "diretta");
    expect(row.sale).toMatchObject({
      channel: "diretta",
      event_name: "Vendita diretta",
      payment: "paypal",
      created_at: "2026-01-15T12:00:00.000Z",
      stock_applied: 1,
    });
    expect(row.lines[0]).toMatchObject({ counted: 0, manage_stock: 1 });
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM event_stock").get()).toEqual({ n: 0 });
  });

  it("non supera la giacenza totale", async () => {
    fakeWoo();
    const db = createTestDb();
    await expect(
      registerSale(
        direct({
          expectedTotalCents: 14400,
          lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 6, discount: null }],
        }),
        db,
        env,
      ),
    ).rejects.toThrow("giacenza totale è 5");
  });

  it("rifiutata se nel frattempo è stato attivato un mercatino", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    await expect(registerSale(direct(), db, env)).rejects.toThrow("mercatino spento");
    expect(woo.stock()).toBe(5);
    expect(await listSales(db, "diretta")).toEqual([]);
  });

  it("prodotto personalizzato: titolo e prezzo dalla cassa, nessuna giacenza toccata", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    const res = await registerSale(
      direct({
        payment: "contanti",
        expectedTotalCents: 3900,
        lines: [
          {
            productId: -123,
            name: "  Candela nuova  ",
            unitPriceCents: 1500,
            qty: 1,
            discount: null,
          },
          { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null },
        ],
      }),
      db,
      env,
    );
    expect(res).toMatchObject({ totalCents: 3900, stockPlan: { "1": { stock: 4 } } });
    expect(woo.stock()).toBe(4);
    const [row] = await listSales(db, "diretta");
    expect(row.lines.find((l) => l.product_id === -123)).toMatchObject({
      name: "Candela nuova",
      unit_price_cents: 1500,
      manage_stock: 0,
      counted: 0,
    });
  });

  it("prodotto personalizzato: la categoria scelta in cassa si salva sulla riga", async () => {
    fakeWoo();
    const db = createTestDb();
    await registerSale(
      direct({
        expectedTotalCents: 2900,
        lines: [
          {
            productId: -5,
            name: "Cedro",
            unitPriceCents: 1500,
            qty: 1,
            discount: null,
            category: "candele",
          },
          // Cassa aperta con la versione di prima: nessuna categoria
          { productId: -6, name: "Vecchia", unitPriceCents: 1400, qty: 1, discount: null },
        ],
      }),
      db,
      env,
    );
    const rows = db.raw
      .prepare("SELECT product_id, category FROM sale_lines ORDER BY product_id")
      .all();
    expect(rows).toEqual([
      { product_id: -6, category: null },
      { product_id: -5, category: "candele" },
    ]);
  });

  it("prodotto personalizzato senza nome: rifiutato", async () => {
    fakeWoo();
    await expect(
      registerSale(
        direct({
          expectedTotalCents: 500,
          lines: [{ productId: -1, name: " ", unitPriceCents: 500, qty: 1, discount: null }],
        }),
        createTestDb(),
        env,
      ),
    ).rejects.toThrow("non ha il nome");
  });

  it("elenco per anno (giorno in Italia), dalla più recente", async () => {
    fakeWoo();
    const db = createTestDb();
    const one = (saleId: string, soldOn: string) =>
      registerSale(
        direct({
          saleId,
          soldOn,
          expectedTotalCents: 2400,
          lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null }],
        }),
        db,
        env,
      );
    vi.useFakeTimers({ now: new Date("2026-03-10T10:00:00Z"), toFake: ["Date"] });
    try {
      await one("00000000-0000-4000-8000-000000000001", "2025-12-31");
      await one("00000000-0000-4000-8000-000000000002", "2026-01-02");
      await one("00000000-0000-4000-8000-000000000003", "2026-02-20");
    } finally {
      vi.useRealTimers();
    }
    const byYear = await listDirectSalesByYear(db);
    expect(Object.keys(byYear)).toEqual(["2025", "2026"]);
    expect(byYear[2026].map((s) => s.sale.event_number)).toEqual([3, 2]);
    expect(byYear[2025].map((s) => s.sale.event_number)).toEqual([1]);
    expect(byYear[2026][0].lines.map((l) => l.name)).toEqual(["Ambra"]);
  });

  it("annullamento senza evento attivo: la giacenza torna, le righe personalizzate no", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    const input = direct({
      expectedTotalCents: 3900,
      lines: [
        { productId: -5, name: "Candela nuova", unitPriceCents: 1500, qty: 1, discount: null },
        { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null },
      ],
    });
    await registerSale(input, db, env);
    expect(woo.stock()).toBe(4);
    const plan = await cancelSale(input.saleId, null, db, env);
    expect(plan).toEqual({ "1": { stock: 5 } });
    expect(woo.stock()).toBe(5);
    expect((await getSale(db, input.saleId))!.sale.status).toBe("cancelled");
    // Eliminata: sparisce dalla tendina delle statistiche
    expect(await listDirectSalesByYear(db)).toEqual({});
  });

  it("cambio pagamento fra contanti, SumUp e PayPal", async () => {
    fakeWoo();
    const db = createTestDb();
    const input = direct({
      payment: "contanti",
      cashReceivedCents: 5000,
      expectedTotalCents: 2400,
      lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null }],
    });
    await registerSale(input, db, env);
    await setPayment(db, input.saleId, "paypal");
    expect((await getSale(db, input.saleId))!.sale).toMatchObject({
      payment: "paypal",
      cash_received_cents: null,
    });
  });

  it('pagamento in futuro: in attesa finché non arriva, poi "Pagamento ottenuto" una volta sola', async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    const input = direct({
      payment: "contanti",
      cashReceivedCents: 5000,
      payLater: true,
      expectedTotalCents: 2400,
      lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null }],
    });
    await registerSale(input, db, env);
    // Consegnata subito: la giacenza scende già; i contanti ricevuti non servono
    expect(woo.stock()).toBe(4);
    expect((await getSale(db, input.saleId))!.sale).toMatchObject({
      pay_later: 1,
      paid_at: null,
      cash_received_cents: null,
    });
    const at = "2026-12-07T10:00:00.000Z";
    expect(await markPaid(db, input.saleId, "paypal", null, at)).toBe(true);
    expect((await getSale(db, input.saleId))!.sale).toMatchObject({
      payment: "paypal",
      paid_at: at,
    });
    expect(await markPaid(db, input.saleId, "contanti")).toBe(false);
  });

  it("senza la spunta la vendita è già pagata e non si segna come ottenuta", async () => {
    fakeWoo();
    const db = createTestDb();
    await registerSale(direct(), db, env);
    expect((await getSale(db, direct().saleId))!.sale.pay_later).toBe(0);
    expect(await markPaid(db, direct().saleId, "paypal")).toBe(false);
  });

  it("pagamento valido per il canale e data non futura", async () => {
    const { saleInputSchema } = await import("./sale");
    expect(saleInputSchema.safeParse(direct({ payment: "sumup" })).success).toBe(true);
    expect(saleInputSchema.safeParse(sale({ payment: "paypal" })).success).toBe(false);
    expect(saleInputSchema.safeParse(direct({ payment: "contanti" })).success).toBe(true);
    // Il pagamento in futuro c'è solo nelle vendite dirette
    expect(saleInputSchema.safeParse(direct({ payLater: true })).success).toBe(true);
    expect(saleInputSchema.safeParse(sale({ payLater: true })).success).toBe(false);
    fakeWoo();
    await expect(
      registerSale(direct({ soldOn: "2999-01-01" }), createTestDb(), env),
    ).rejects.toThrow("futura");
  });
});

describe("registrazione della vendita (senza ordine WooCommerce)", () => {
  it("numerazione per mercatino: ogni evento riparte da 1", async () => {
    fakeWoo();
    const db = await seededDb();
    const ids = [
      "6f1c2a52-6a3f-4c41-9d0f-2b8f5b3c9a11",
      "6f1c2a52-6a3f-4c41-9d0f-2b8f5b3c9a12",
      "6f1c2a52-6a3f-4c41-9d0f-2b8f5b3c9a13",
    ];
    const one = (saleId: string) =>
      sale({
        saleId,
        cashReceivedCents: null,
        expectedTotalCents: 2400,
        lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null }],
      });
    // Due vendite di un mercatino precedente occupano i numeri 1 e 2 del contatore unico
    db.raw.exec(
      `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
         discount_cents, total_cents, stock_plan)
       VALUES ('old1', 'old', 'Vecchio', '2026-11-01T10:00:00Z', 'contanti', 100, 0, 100, '{}'),
              ('old2', 'old', 'Vecchio', '2026-11-01T11:00:00Z', 'contanti', 100, 0, 100, '{}')`,
    );
    expect((await registerSale(one(ids[0]), db, env)).saleNumber).toBe(1);
    expect((await registerSale(one(ids[1]), db, env)).saleNumber).toBe(2);
    // Stessa vendita inviata di nuovo: stesso numero
    expect((await registerSale(one(ids[1]), db, env)).saleNumber).toBe(2);
    const list = await listSales(db, EVENT.id);
    expect(list.map((s) => [s.sale.number, s.sale.event_number])).toEqual([
      [4, 2],
      [3, 1],
    ]);
    expect((await listSales(db, "old")).map((s) => s.sale.event_number)).toEqual([2, 1]);
  });

  it("omaggio: vendita da 0 € che scala comunque giacenza e pezzi al banco", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    const res = await registerSale(
      sale({
        cashReceivedCents: null,
        expectedTotalCents: 0,
        lines: [
          {
            productId: 1,
            name: "Ambra",
            unitPriceCents: 2400,
            qty: 1,
            discount: { type: "percent", percent: 100 },
          },
        ],
      }),
      db,
      env,
    );
    expect(res).toMatchObject({ saleNumber: 1, totalCents: 0 });
    expect(woo.stock()).toBe(4);
    expect(eventStockOf(db)).toBe("2");
    const [line] = (await listSales(db, EVENT.id))[0].lines;
    expect(line).toMatchObject({ discount_type: "percent", discount_value: 100, total_cents: 0 });
  });

  it("salva la vendita su D1 e scala giacenza e pezzi al banco con un solo batch", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    const res = await registerSale(sale({ customerEmail: "Giulia@Gmail.com" }), db, env);
    expect(res).toMatchObject({ saleNumber: 1, totalCents: 4800, resumed: false });
    expect(res.stockPlan).toEqual({ "1": { stock: 3, event: 1 } });
    expect(woo.calls).toEqual(["GET products", "POST products/batch"]);
    expect(woo.stock()).toBe(3);
    expect(eventStockOf(db)).toBe("1");
    const row = db.raw.prepare("SELECT * FROM sales").get() as Record<string, unknown>;
    expect(row).toMatchObject({
      event_name: "Beauty Garden",
      payment: "contanti",
      total_cents: 4800,
      cash_received_cents: 5000,
      customer_email: "giulia@gmail.com",
      status: "completed",
      stock_applied: 1,
    });
    expect(db.raw.prepare("SELECT product_id, qty, total_cents FROM sale_lines").all()).toEqual([
      { product_id: 1, qty: 2, total_cents: 4800 },
    ]);
  });

  it("i numeri di vendita sono progressivi", async () => {
    fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    const second = await registerSale(
      sale({
        saleId: "0b9f6a1e-2d3c-4e5f-8a7b-1c2d3e4f5a6b",
        expectedTotalCents: 2400,
        lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null }],
      }),
      db,
      env,
    );
    expect(second.saleNumber).toBe(2);
  });

  it("se WooCommerce non risponde, il nuovo tentativo riprende la stessa vendita senza doppioni", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    woo.failBatchTimes(3); // anche i 2 nuovi tentativi automatici falliscono
    await expect(registerSale(sale(), db, env)).rejects.toThrow();
    expect(db.raw.prepare("SELECT stock_applied FROM sales").get()).toEqual({ stock_applied: 0 });
    expect(woo.stock()).toBe(5);

    const res = await registerSale(sale(), db, env);
    expect(res.resumed).toBe(true);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM sales").get()).toEqual({ n: 1 });
    expect(woo.stock()).toBe(3);
    expect(eventStockOf(db)).toBe("1");
  });

  it("un doppio invio della stessa vendita non scala due volte", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    const again = await registerSale(sale(), db, env);
    expect(again).toMatchObject({ saleNumber: 1, resumed: true });
    expect(woo.stock()).toBe(3);
    expect(woo.calls.filter((c) => c === "POST products/batch")).toHaveLength(1);
  });

  it("se il carrello è cambiato rispetto a una vendita già registrata, si ferma", async () => {
    fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    await expect(
      registerSale(
        sale({
          expectedTotalCents: 2400,
          lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null }],
        }),
        db,
        env,
      ),
    ).rejects.toThrow(/già la vendita n. 1/);
  });

  it("rifiuta la vendita se l'evento è cambiato o i pezzi non bastano, senza scrivere nulla", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    await expect(registerSale(sale({ eventId: "altro" }), db, env)).rejects.toThrow(
      /evento attivo è cambiato/,
    );
    await expect(
      registerSale(
        sale({
          expectedTotalCents: 9600,
          lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 4, discount: null }],
        }),
        db,
        env,
      ),
    ).rejects.toThrow(/ne restano 3/);
    expect(woo.calls).not.toContain("POST products/batch");
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM sales").get()).toEqual({ n: 0 });
    expect(eventStockOf(db)).toBe("3");
  });

  it("in modalità test blocca i prodotti fuori dall'allowlist prima di leggere o scrivere", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    await expect(registerSale(sale(), db, { ...env, WOO_WRITE_ALLOWLIST: [1228] })).rejects.toThrow(
      /WOO_WRITE_ALLOWLIST/,
    );
    expect(woo.calls).toEqual([]);
  });
});

describe("annullamento della vendita", () => {
  it("rimette giacenza e pezzi al banco e segna la vendita come annullata", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    expect([woo.stock(), eventStockOf(db)]).toEqual([3, "1"]);
    const plan = await cancelSale(sale().saleId, "e1", db, env);
    expect(plan).toEqual({ "1": { stock: 5, event: 3 } });
    expect([woo.stock(), eventStockOf(db)]).toEqual([5, "3"]);
    expect(db.raw.prepare("SELECT status FROM sales").get()).toEqual({ status: "cancelled" });
  });

  it("non si annulla due volte", async () => {
    fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    await cancelSale(sale().saleId, "e1", db, env);
    await expect(cancelSale(sale().saleId, "e1", db, env)).rejects.toThrow(/già annullata/);
  });

  it("una vendita del mercatino non si annulla senza il suo evento attivo", async () => {
    fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    await expect(cancelSale(sale().saleId, null, db, env)).rejects.toThrow(/evento attivo/);
  });

  it("dopo un errore, il nuovo tentativo riscrive gli stessi valori senza ripristinare due volte", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    woo.failBatchTimes(3);
    await expect(cancelSale(sale().saleId, "e1", db, env)).rejects.toThrow();
    expect(woo.stock()).toBe(3);
    await cancelSale(sale().saleId, "e1", db, env);
    await expect(cancelSale(sale().saleId, "e1", db, env)).rejects.toThrow(/già annullata/);
    expect([woo.stock(), eventStockOf(db)]).toEqual([5, "3"]);
  });

  it("solo per le vendite dell'evento attivo", async () => {
    fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    await expect(cancelSale(sale().saleId, "altro-evento", db, env)).rejects.toThrow(
      /evento attivo/,
    );
  });
});

describe("elenco vendite e correzione del pagamento", () => {
  it("elenca le vendite dell'evento dalla più recente, con le righe", async () => {
    fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    await registerSale(
      sale({
        saleId: "0b9f6a1e-2d3c-4e5f-8a7b-1c2d3e4f5a6b",
        payment: "sumup",
        cashReceivedCents: null,
        expectedTotalCents: 2400,
        lines: [{ productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null }],
      }),
      db,
      env,
    );
    const list = await listSales(db, "e1");
    expect(list.map((x) => [x.sale.number, x.sale.payment, x.lines.map((l) => l.qty)])).toEqual([
      [2, "sumup", [1]],
      [1, "contanti", [2]],
    ]);
    expect(await listSales(db, "altro")).toEqual([]);
  });

  it("corregge il metodo di pagamento (passando a SumUp i contanti ricevuti si azzerano)", async () => {
    fakeWoo();
    const db = await seededDb();
    await registerSale(sale(), db, env);
    await setPayment(db, sale().saleId, "sumup");
    expect(db.raw.prepare("SELECT payment, cash_received_cents FROM sales").get()).toEqual({
      payment: "sumup",
      cash_received_cents: null,
    });
  });

  it("registra chi vende, chi cambia il pagamento e chi annulla", async () => {
    fakeWoo();
    const db = await seededDb();
    const a = await createFirstUser(db, {
      username: "andrea",
      displayName: "Andrea",
      passwordHash: "h",
    });
    if (!a.ok) throw new Error();
    const g = await createUser(db, {
      username: "gilda",
      displayName: "Gilda",
      passwordHash: "h",
      createdBy: a.user.id,
    });
    if (!g.ok) throw new Error();
    await registerSale(sale(), db, env, a.user.id);
    await setPayment(db, sale().saleId, "sumup", g.user.id);
    let [row] = await listSales(db, "e1");
    expect(row.sale).toMatchObject({
      created_by_name: "Andrea",
      payment_changed_by_name: "Gilda",
      cancelled_by_name: null,
    });
    await cancelSale(sale().saleId, "e1", db, env, g.user.id);
    [row] = await listSales(db, "e1");
    expect(row.sale).toMatchObject({ status: "cancelled", cancelled_by_name: "Gilda" });
  });

  it("due dispositivi vendono lo stesso prodotto insieme: uno alla volta, giacenze giuste", async () => {
    // Ambra: 5 in giacenza, 3 al banco. Due vendite da 1 pezzo confermate nello stesso istante.
    fakeWoo();
    const db = await seededDb();
    const sellWith = (userName: string, saleId: string) =>
      withStockLock(
        db,
        { userName, operation: "sale" },
        () =>
          registerSale(
            sale({
              saleId,
              expectedTotalCents: 2400,
              cashReceivedCents: 2400,
              lines: [
                { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null },
              ],
            }),
            db,
            env,
          ),
        // il secondo riprova finché il primo non ha finito (come fa la cassa)
        { waitMs: 5_000 },
      );
    await Promise.all([
      sellWith("Andrea", "11111111-1111-4111-8111-111111111111"),
      sellWith("Gilda", "22222222-2222-4222-8222-222222222222"),
    ]);
    // ognuna ha riletto i valori dopo l'altra: 5 → 3 in giacenza, 3 → 1 al banco
    expect(eventStockOf(db)).toBe("1");
    const rows = db.raw.prepare("SELECT stock_plan FROM sales ORDER BY number").all() as {
      stock_plan: string;
    }[];
    expect(rows.map((r) => JSON.parse(r.stock_plan)["1"])).toEqual([
      { stock: 4, event: 2 },
      { stock: 3, event: 1 },
    ]);
  });

  it("se l'altro ha appena venduto gli ultimi pezzi, la seconda vendita si ferma", async () => {
    // 3 al banco: Andrea ne vende 2, Gilda (subito dopo) ne vorrebbe altri 2
    fakeWoo();
    const db = await seededDb();
    const sellWith = (userName: string, saleId: string) =>
      withStockLock(
        db,
        { userName, operation: "sale" },
        () => registerSale(sale({ saleId }), db, env),
        { waitMs: 5_000 },
      );
    const [first, second] = await Promise.allSettled([
      sellWith("Andrea", "11111111-1111-4111-8111-111111111111"),
      sellWith("Gilda", "22222222-2222-4222-8222-222222222222"),
    ]);
    expect(first.status).toBe("fulfilled");
    expect(second.status).toBe("rejected");
    expect(String((second as PromiseRejectedResult).reason)).toMatch(/banco/);
    expect(eventStockOf(db)).toBe("1");
  });

  it("con le giacenze occupate la vendita non parte e il carrello resta da riprovare", async () => {
    fakeWoo();
    const db = await seededDb();
    await tryAcquire(db, { userName: "Andrea", operation: "sale" });
    await expect(
      withStockLock(db, { userName: "Gilda", operation: "sale" }, () =>
        registerSale(sale(), db, env),
      ),
    ).rejects.toBeInstanceOf(StockBusyError);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM sales").get()).toEqual({ n: 0 });
    expect(eventStockOf(db)).toBe("3");
  });

  it("carico bloccato dalla prima vendita valida (le annullate non contano)", async () => {
    fakeWoo();
    const db = await seededDb();
    expect(await validSalesCount(db, "e1")).toBe(0);
    await registerSale(sale(), db, env);
    expect(await validSalesCount(db, "e1")).toBe(1);
    await cancelSale(sale().saleId, "e1", db, env);
    expect(await validSalesCount(db, "e1")).toBe(0);
  });
});

describe("prodotti creati solo per l'evento", () => {
  it("si vendono e si annullano senza toccare WooCommerce, anche in modalità test", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    const id = await addEventProduct(db, EVENT.id, {
      category: "Natale",
      name: "Stella",
      priceCents: 1000,
      qty: 3,
    });
    const testEnv = { ...env, WOO_WRITE_ALLOWLIST: [999] };
    const input = sale({
      cashReceivedCents: null,
      expectedTotalCents: 2000,
      lines: [{ productId: id, name: "Stella", unitPriceCents: 1000, qty: 2, discount: null }],
    });
    const res = await registerSale(input, db, testEnv);
    expect(res.stockPlan).toEqual({ [String(id)]: { event: 1 } });
    expect(woo.calls).toEqual([]);
    expect((await getEventStock(db, EVENT.id)).get(id)).toBe(1);

    await cancelSale(input.saleId, EVENT.id, db, testEnv);
    expect(woo.calls).toEqual([]);
    expect((await getEventStock(db, EVENT.id)).get(id)).toBe(3);
  });

  it("insieme a un prodotto WooCommerce: a WooCommerce va solo quello", async () => {
    const woo = fakeWoo();
    const db = await seededDb();
    const id = await addEventProduct(db, EVENT.id, {
      category: "Natale",
      name: "Stella",
      priceCents: 1000,
      qty: 1,
    });
    await registerSale(
      sale({
        cashReceivedCents: null,
        expectedTotalCents: 3400,
        lines: [
          { productId: 1, name: "Ambra", unitPriceCents: 2400, qty: 1, discount: null },
          { productId: id, name: "Stella", unitPriceCents: 1000, qty: 1, discount: null },
        ],
      }),
      db,
      env,
    );
    expect(woo.stock()).toBe(4);
    expect(eventStockOf(db)).toBe("2");
    expect((await getEventStock(db, EVENT.id)).get(id)).toBe(0);
  });

  it("finiti al banco non si vendono", async () => {
    fakeWoo();
    const db = await seededDb();
    const id = await addEventProduct(db, EVENT.id, {
      category: "Natale",
      name: "Stella",
      priceCents: 1000,
      qty: 0,
    });
    await expect(
      registerSale(
        sale({
          cashReceivedCents: null,
          expectedTotalCents: 1000,
          lines: [{ productId: id, name: "Stella", unitPriceCents: 1000, qty: 1, discount: null }],
        }),
        db,
        env,
      ),
    ).rejects.toThrow("Stella è finito al banco.");
  });
});
