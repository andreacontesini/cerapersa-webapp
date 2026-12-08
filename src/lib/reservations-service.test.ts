import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import type { WooEnv } from "./env";
import { insertEvent } from "./events-repo";
import {
  getReservation,
  hasOverdueReservations,
  listOpenReservations,
  newReservationSchema,
  reservationDelta,
  reservedByProduct,
  type NewReservation,
} from "./reservations";
import { cancelReservation, createReservation, updateReservation } from "./reservations-service";
import type { SaleInput } from "./sale";
import { getSale } from "./sales-repo";
import { cancelSale, registerSale } from "./sales-service";
import type { WooProduct } from "./woo/types";

const env: WooEnv = {
  WOO_BASE_URL: "https://shop.test",
  WOO_CONSUMER_KEY: "ck_k",
  WOO_CONSUMER_SECRET: "cs_s",
  WOO_TEST_PRODUCT_ID: null,
  WOO_WRITE_ALLOWLIST: [],
};

const product = (id: number, name: string, stock: number): WooProduct => ({
  id,
  name,
  status: "publish",
  type: "simple",
  price: "24",
  regular_price: "24",
  sale_price: "",
  on_sale: false,
  manage_stock: true,
  stock_quantity: stock,
  stock_status: "instock",
  categories: [],
  images: [],
  meta_data: [],
});

/** WooCommerce finto: Ambra (5 pezzi) e Mirra (2 pezzi); il batch può fallire a comando. */
function fakeWoo() {
  const products = [product(1, "Ambra", 5), product(2, "Mirra", 2)];
  let failBatch = 0;
  let batches = 0;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "x-wp-totalpages": "1" } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string, init: RequestInit = {}) => {
      const u = new URL(String(url));
      const key = `${init.method ?? "GET"} ${u.pathname.replace("/wp-json/wc/v3/", "")}`;
      if (key === "GET products") {
        const ids = (u.searchParams.get("include") ?? "").split(",").map(Number);
        return json(products.filter((p) => ids.includes(p.id)));
      }
      if (key === "POST products/batch") {
        if (failBatch > 0) {
          failBatch--;
          return json({ message: "errore simulato" }, 500);
        }
        batches++;
        const body = JSON.parse(String(init.body));
        for (const up of body.update) {
          const p = products.find((x) => x.id === up.id)!;
          if (up.stock_quantity !== undefined) p.stock_quantity = up.stock_quantity;
        }
        return json({ update: body.update });
      }
      return json({ message: `non gestito: ${key}` }, 404);
    }),
  );
  return {
    stock: (id: number) => products.find((p) => p.id === id)!.stock_quantity,
    failBatchTimes: (n: number) => {
      failBatch = n;
    },
    batches: () => batches,
  };
}

const ID = "0b0d6a41-7a52-4a8e-9d55-1c3a4f0e2b11";
const line = (productId: number, qty: number, name = productId === 1 ? "Ambra" : "Mirra") => ({
  productId,
  name,
  unitPriceCents: 2400,
  qty,
  discount: null,
});
const reservation = (over: Partial<NewReservation> = {}): NewReservation => ({
  id: ID,
  customerName: "Giulia",
  note: "",
  pickupOn: "",
  lines: [line(1, 2)],
  ...over,
});
const pickupSale = (over: Partial<SaleInput> = {}): SaleInput => ({
  saleId: "6f1c2a52-6a3f-4c41-9d0f-2b8f5b3c9a10",
  channel: "diretta",
  eventId: "diretta",
  payment: "paypal",
  customerEmail: "",
  customerFirstName: "",
  customerLastName: "",
  cashReceivedCents: null,
  expectedTotalCents: 4800,
  payLater: false,
  reservationId: ID,
  lines: [line(1, 2)],
  ...over,
});

afterEach(() => vi.unstubAllGlobals());

describe("prenotazioni", () => {
  it("dati: nome del cliente obbligatorio, solo prodotti del magazzino", () => {
    expect(newReservationSchema.safeParse({ ...reservation(), customerName: " " }).success).toBe(
      false,
    );
    expect(
      newReservationSchema.safeParse({ ...reservation(), lines: [line(-5, 1, "Personalizzato")] })
        .success,
    ).toBe(false);
    expect(newReservationSchema.safeParse(reservation({ pickupOn: "2026-12-20" })).success).toBe(
      true,
    );
  });

  it("la prenotazione scala subito la giacenza (anche dal sito) e si vede in cassa", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    const res = await createReservation(reservation(), db, env);
    expect(res.number).toBe(1);
    expect(woo.stock(1)).toBe(3);
    expect(await reservedByProduct(db)).toEqual({ 1: 2 });
    const [open] = await listOpenReservations(db);
    expect(open.customer_name).toBe("Giulia");
    expect(open.stock_applied).toBe(1);
  });

  it("non si prenota più di quanto c'è, né a mercatino attivo", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    await expect(createReservation(reservation({ lines: [line(2, 3)] }), db, env)).rejects.toThrow(
      "ne restano 2",
    );
    await insertEvent(db, {
      id: "e1",
      name: "Beauty Garden",
      date: "2026-12-20",
      location: null,
      status: "active",
    });
    await expect(createReservation(reservation(), db, env)).rejects.toThrow("mercatino spento");
    expect(woo.stock(1)).toBe(5);
    expect(woo.stock(2)).toBe(2);
    expect(await listOpenReservations(db)).toEqual([]);
  });

  it("se WooCommerce non risponde, il nuovo tentativo completa senza scalare due volte", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    woo.failBatchTimes(3); // anche i nuovi tentativi automatici
    await expect(createReservation(reservation(), db, env)).rejects.toThrow();
    expect(woo.stock(1)).toBe(5);
    expect((await getReservation(db, ID))?.stock_applied).toBe(0);
    await createReservation(reservation(), db, env);
    await createReservation(reservation(), db, env);
    expect(woo.stock(1)).toBe(3);
    expect((await getReservation(db, ID))?.stock_applied).toBe(1);
  });

  it("modifica: scala o rimette solo la differenza, e aggiorna i dati del cliente", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    await createReservation(reservation(), db, env);
    // Un'Ambra in più e due Mirra
    await updateReservation(
      { ...reservation(), customerName: "Giulia R.", lines: [line(1, 3), line(2, 2)] },
      db,
      env,
    );
    expect(woo.stock(1)).toBe(2);
    expect(woo.stock(2)).toBe(0);
    // Tolta la Mirra, una sola Ambra
    await updateReservation({ ...reservation(), lines: [line(1, 1)] }, db, env);
    expect(woo.stock(1)).toBe(4);
    expect(woo.stock(2)).toBe(2);
    const r = (await getReservation(db, ID))!;
    expect(JSON.parse(r.lines)).toEqual([line(1, 1)]);
    expect(r.edit_plan).toBeNull();
    // Non oltre la giacenza: ci sono 4 Ambra libere + 1 già prenotata
    await expect(
      updateReservation({ ...reservation(), lines: [line(1, 6)] }, db, env),
    ).rejects.toThrow("ne restano 4, ne servono 5");
  });

  it("modifica interrotta da WooCommerce: il nuovo tentativo non sposta i pezzi due volte", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    await createReservation(reservation(), db, env);
    woo.failBatchTimes(3); // anche i nuovi tentativi automatici
    const edit = { ...reservation(), lines: [line(1, 4)] };
    await expect(updateReservation(edit, db, env)).rejects.toThrow();
    expect(woo.stock(1)).toBe(3);
    await updateReservation(edit, db, env);
    expect(woo.stock(1)).toBe(1);
    expect(JSON.parse((await getReservation(db, ID))!.lines)).toEqual([line(1, 4)]);
  });

  it("annullata: i pezzi tornano in giacenza, anche con un mercatino attivo", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    await createReservation(reservation(), db, env);
    await insertEvent(db, {
      id: "e1",
      name: "Beauty Garden",
      date: "2026-12-20",
      location: null,
      status: "active",
    });
    await expect(
      updateReservation({ ...reservation(), lines: [line(1, 1)] }, db, env),
    ).rejects.toThrow("mercatino spento");
    woo.failBatchTimes(3); // anche i nuovi tentativi automatici
    await expect(cancelReservation(ID, db, env)).rejects.toThrow();
    await cancelReservation(ID, db, env);
    expect(woo.stock(1)).toBe(5);
    expect((await getReservation(db, ID))?.status).toBe("cancelled");
    await expect(cancelReservation(ID, db, env)).rejects.toThrow("già stata ritirata o annullata");
    expect(await reservedByProduct(db)).toEqual({});
  });

  it("ritiro: diventa una vendita diretta senza scalare di nuovo la giacenza", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    await createReservation(reservation(), db, env);
    // Le altre 3 Ambra vendute online: la giacenza è 0, ma i 2 pezzi prenotati sono del cliente
    await vi.mocked(fetch)(new URL("https://shop.test/wp-json/wc/v3/products/batch"), {
      method: "POST",
      body: JSON.stringify({ update: [{ id: 1, stock_quantity: 0 }] }),
    });
    const before = woo.batches();
    const res = await registerSale(pickupSale(), db, env);
    expect(res.stockPlan).toEqual({});
    expect(woo.batches()).toBe(before);
    expect(woo.stock(1)).toBe(0);
    const r = (await getReservation(db, ID))!;
    expect(r.status).toBe("picked_up");
    expect(r.sale_id).toBe(pickupSale().saleId);
    const saved = (await getSale(db, pickupSale().saleId))!;
    expect(saved.sale.total_cents).toBe(4800);
    // Un nuovo invio della stessa vendita non cambia nulla
    await registerSale(pickupSale(), db, env);
    expect(woo.stock(1)).toBe(0);
    // Annullando poi la vendita i pezzi tornano in giacenza
    await cancelSale(pickupSale().saleId, null, db, env);
    expect(woo.stock(1)).toBe(2);
  });

  it("ritiro: il carrello deve essere quello prenotato, e una prenotazione si ritira una volta", async () => {
    const woo = fakeWoo();
    const db = createTestDb();
    await createReservation(reservation(), db, env);
    await expect(
      registerSale(pickupSale({ expectedTotalCents: 7200, lines: [line(1, 3)] }), db, env),
    ).rejects.toThrow("non corrisponde alla prenotazione");
    await registerSale(pickupSale(), db, env);
    await expect(
      registerSale(pickupSale({ saleId: "1e7a3c12-0b4d-4f2a-8c55-7d9e0a1b2c33" }), db, env),
    ).rejects.toThrow("già stata ritirata");
    expect(woo.stock(1)).toBe(3);
  });

  it("pallino per le prenotazioni con il ritiro già passato; differenze fra versioni", async () => {
    fakeWoo();
    const db = createTestDb();
    await createReservation(reservation({ pickupOn: "2026-12-07" }), db, env);
    expect(await hasOverdueReservations(db, "2026-12-07")).toBe(false);
    expect(await hasOverdueReservations(db, "2026-12-08")).toBe(true);
    expect(reservationDelta([line(1, 2), line(2, 1)], [line(1, 3)])).toEqual(
      new Map([
        [1, 1],
        [2, -1],
      ]),
    );
  });
});
