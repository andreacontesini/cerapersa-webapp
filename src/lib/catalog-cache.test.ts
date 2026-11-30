import { describe, expect, it, vi } from "vitest";
import type { PosProduct } from "./catalog";
import { createTestDb } from "./db/sqlite-test";

vi.mock("./background", () => ({ runInBackground: vi.fn() }));
vi.mock("./db/server", () => ({ getDb: vi.fn() }));
const { invalidateCatalog, patchCatalogStock } = await import("./catalog-cache");

const product = (over: Partial<PosProduct>): PosProduct => ({
  id: 1,
  name: "Ambra",
  categories: [],
  priceCents: 2400,
  regularPriceCents: 2400,
  onSale: false,
  imageUrl: null,
  manageStock: true,
  stockTotal: 5,
  eventStock: 3,
  homeStock: 2,
  stockMismatch: false,
  isTestProduct: false,
  ...over,
});

function seed(db: ReturnType<typeof createTestDb>, products: PosProduct[]) {
  db.raw
    .prepare("INSERT INTO catalog_cache (key, data, fetched_at) VALUES ('pos', ?, ?)")
    .run(JSON.stringify({ products, event: { status: "none" }, testMode: false }), 1000);
}
const read = (db: ReturnType<typeof createTestDb>) => {
  const row = db.raw.prepare("SELECT data, fetched_at FROM catalog_cache").get() as
    { data: string; fetched_at: number } | undefined;
  return row ? { ...JSON.parse(row.data), fetchedAt: row.fetched_at } : null;
};

describe("copia del catalogo", () => {
  it("dopo una vendita corregge giacenza, pezzi al banco e casa senza rileggere WooCommerce", async () => {
    const db = createTestDb();
    seed(db, [product({ id: 1 }), product({ id: 2, name: "Miele" })]);
    await patchCatalogStock([{ id: 1, stockTotal: 3, eventStock: 1 }], db);
    const c = read(db);
    expect(c.products[0]).toMatchObject({ stockTotal: 3, eventStock: 1, homeStock: 2 });
    expect(c.products[1]).toMatchObject({ stockTotal: 5, eventStock: 3 });
    expect(c.fetchedAt).toBe(1000);
  });

  it("i prodotti senza giacenza gestita possono tornare non contati", async () => {
    const db = createTestDb();
    seed(db, [
      product({ id: 964, manageStock: false, stockTotal: null, eventStock: 4, homeStock: null }),
    ]);
    await patchCatalogStock([{ id: 964, eventStock: null }], db);
    expect(read(db).products[0]).toMatchObject({ eventStock: null, homeStock: null });
  });

  it("si svuota dopo una modifica dell'evento", async () => {
    const db = createTestDb();
    seed(db, [product({})]);
    await invalidateCatalog(db);
    expect(read(db)).toBeNull();
  });
});
