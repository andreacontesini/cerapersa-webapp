import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  appProductSales,
  archiveProductSales,
  categoryGuess,
  categoryOf,
  listArchiveMarkets,
  mergeProductSales,
  onlineProductSales,
} from "./product-stats";
import { parseOrder, type WooOrderSummary } from "./online-stats";

const cat = (slug: string) => [{ id: 1, name: slug, slug }];

describe("pezzi venduti per prodotto e categoria", () => {
  it("categoria dal catalogo WooCommerce; il resto (anche i bastoncini di Palo Santo) è altro", () => {
    expect(categoryOf({ name: "Ambra", categories: cat("candele-di-soia") })).toBe("candele");
    expect(categoryOf({ name: "Iris", categories: cat("home-spray") })).toBe("spray");
    // Il Palo Santo spray resta uno spray
    expect(categoryOf({ name: "Palo Santo", categories: cat("home-spray") })).toBe("spray");
    expect(categoryOf({ name: "Palo Santo (3pz)", categories: cat("altri-prodotti") })).toBe(
      "altro",
    );
    expect(categoryOf({ name: "Tazza", categories: cat("altri-prodotti") })).toBe("altro");
    expect(categoryOf(undefined)).toBe("altro");
  });

  it("archivio e cassa: annullate escluse, anno all'ora italiana, nomi dal catalogo, somma", async () => {
    const db = createTestDb();
    db.raw.exec(
      `INSERT INTO archive_markets (id, year, name, gross_cents, spent_cents, created_at)
         VALUES (1, 2025, 'Mercatino A', 10000, NULL, 'x'), (2, 2025, 'Mercatino B', 5000, 1000, 'x');
       INSERT INTO archive_market_items (market_id, category, product, qty)
         VALUES (1, 'candele', 'Ambra', 2), (2, 'candele', 'Ambra', 1), (2, 'spray', 'Iris', 3);`,
    );
    const sale = (id: string, at: string, status: string, productId: number, qty: number) => {
      db.raw
        .prepare(
          `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
             discount_cents, total_cents, stock_plan, status, channel)
           VALUES (?, 'e1', 'Mercatino', ?, 'contanti', 0, 0, 0, '{}', ?, 'mercatino')`,
        )
        .run(id, at, status);
      db.raw
        .prepare(
          `INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents,
             discount_cents, total_cents, manage_stock, counted)
           VALUES (?, ?, 'Nome vecchio', ?, 0, 0, 0, 1, 1)`,
        )
        .run(id, productId, qty);
    };
    sale("s1", "2025-06-01T10:00:00Z", "completed", 10, 1);
    sale("s2", "2025-06-01T11:00:00Z", "cancelled", 10, 5);
    // 31/12 alle 23:30 UTC è già il 2026 in Italia
    sale("s3", "2025-12-31T23:30:00Z", "completed", 10, 4);
    sale("s4", "2026-02-01T10:00:00Z", "completed", -3, 1);

    expect((await listArchiveMarkets(db)).map((m) => m.name)).toEqual([
      "Mercatino A",
      "Mercatino B",
    ]);
    const archive = await archiveProductSales(db);
    const app = await appProductSales(db, [
      { id: 10, name: "Ambra", categories: cat("candele-di-soia") },
    ]);
    expect(app.sort((a, b) => a.year - b.year || a.qty - b.qty)).toEqual([
      { year: 2025, category: "candele", product: "Ambra", qty: 1 },
      { year: 2026, category: "altro", product: "Nome vecchio", qty: 1 },
      { year: 2026, category: "candele", product: "Ambra", qty: 4 },
    ]);
    const merged = mergeProductSales(archive, app).filter((s) => s.year === 2025);
    expect(merged.sort((a, b) => a.product.localeCompare(b.product))).toEqual([
      { year: 2025, category: "candele", product: "Ambra", qty: 4 },
      { year: 2025, category: "spray", product: "Iris", qty: 3 },
    ]);
  });

  it("ordini online: prodotti dalle righe dell'ordine, rimborsati esclusi, nomi dal catalogo", () => {
    const woo: WooOrderSummary = {
      id: 1,
      number: "1",
      status: "completed",
      date_created: "2025-05-01T10:00:00",
      total: "30.00",
      shipping_total: "0",
      total_tax: "0",
      line_items: [
        { product_id: 10, name: "Ambra - candela", quantity: 2 },
        { product_id: 99, name: " Lemon Tea ", quantity: 1 },
        { product_id: 11, name: "Vuota", quantity: 0 },
      ],
    };
    const order = parseOrder(woo);
    expect(order.items).toEqual([
      { productId: 10, name: "Ambra - candela", qty: 2 },
      { productId: 99, name: "Lemon Tea", qty: 1 },
    ]);
    const older = parseOrder({
      ...woo,
      date_created: "2024-03-01T10:00:00",
      line_items: [
        { product_id: 99, name: "Lemon &amp; Tea", quantity: 1 },
        { product_id: 0, name: "Spray eliminato", quantity: 1 },
        { product_id: 0, name: "African Tonka", quantity: 1 },
      ],
    });
    const guess = categoryGuess([
      { year: 2024, category: "spray", product: "lemon tea", qty: 3 },
      { year: 2024, category: "candele", product: "Lemon Tea", qty: 1 },
      { year: 2024, category: "spray", product: "African Tonka", qty: 9 },
    ]);
    const sales = onlineProductSales(
      { 2025: [order, { ...order, status: "refunded" }], 2024: [older] },
      [{ id: 10, name: "Ambra", categories: cat("candele-di-soia") }],
      guess,
    );
    // Prodotto non più nel catalogo: nome più recente dello stesso id, categoria dal nome
    // (le indicazioni di Andrea prevalgono: African Tonka online era la candela)
    expect(sales).toEqual([
      { year: 2024, category: "spray", product: "Lemon Tea", qty: 1 },
      { year: 2024, category: "altro", product: "Spray eliminato", qty: 1 },
      { year: 2024, category: "candele", product: "African Tonka", qty: 1 },
      { year: 2025, category: "candele", product: "Ambra", qty: 2 },
      { year: 2025, category: "spray", product: "Lemon Tea", qty: 1 },
    ]);
  });
});

describe("prodotti senza WooCommerce (id negativo)", () => {
  it("categoria scelta in cassa, poi quella del prodotto dell'evento, poi dal nome", async () => {
    const db = createTestDb();
    db.raw.exec(
      `INSERT INTO events (id, name, date, status, created_at) VALUES ('e1', 'Mercatino', '2026-12-01', 'closed', 'x');
       INSERT INTO event_products (id, event_id, name, category, price_cents, created_at)
         VALUES (7, 'e1', 'Elicriso', 'Home Spray', 1400, 'x'), (8, 'e1', 'Stella', 'Decorazioni', 500, 'x');`,
    );
    const sale = (id: string, productId: number, name: string, category: string | null) => {
      db.raw
        .prepare(
          `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
             discount_cents, total_cents, stock_plan, status, channel)
           VALUES (?, 'e1', 'Mercatino', '2026-12-08T10:00:00Z', 'contanti', 0, 0, 0, '{}', 'completed', 'diretta')`,
        )
        .run(id);
      db.raw
        .prepare(
          `INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents,
             discount_cents, total_cents, manage_stock, counted, category)
           VALUES (?, ?, ?, 1, 0, 0, 0, 0, 0, ?)`,
        )
        .run(id, productId, name, category);
    };
    sale("s1", -101, "Candela nuova", "candele");
    sale("s2", -7, "Elicriso", null);
    sale("s3", -8, "Stella", null);
    sale("s4", -102, "Cedro e Quercia", null);
    sale("s5", -103, "Sconosciuto", null);
    const guess = categoryGuess([]);
    const app = await appProductSales(db, [], guess);
    expect(Object.fromEntries(app.map((s) => [s.product, s.category]))).toEqual({
      "Candela nuova": "candele",
      Elicriso: "spray",
      Stella: "altro",
      "Cedro e Quercia": "candele",
      Sconosciuto: "altro",
    });
  });
});
