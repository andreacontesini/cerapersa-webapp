import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  addEventProduct,
  categoryChoices,
  deleteEventProduct,
  eventOnlyProducts,
  eventProductHasSales,
  eventProductRowId,
  isEventOnlyId,
  listEventProducts,
  parseEventProductInput,
  toEventOnlyProduct,
  updateEventProduct,
  type EventProductRow,
} from "./event-products";
import { getEventStock } from "./event-stock-repo";
import { planLoad } from "./load";
import type { PosProduct } from "./catalog";

const row = (over: Partial<EventProductRow> = {}): EventProductRow => ({
  id: 7,
  event_id: "e1",
  name: "Candela di Natale",
  category: "candele di soia",
  price_cents: 1500,
  created_at: "2026-12-03T10:00:00Z",
  created_by: null,
  ...over,
});

describe("prodotti solo per l'evento", () => {
  it("in cassa hanno id negativo, pezzi contati e la categoria WooCommerce con lo stesso nome", () => {
    const p = toEventOnlyProduct(row(), new Map([[-7, 4]]), [
      { id: 10, name: "Candele di soia", slug: "candele" },
    ]);
    expect(p).toMatchObject({
      id: -7,
      name: "Candela di Natale",
      priceCents: 1500,
      manageStock: false,
      stockTotal: null,
      eventStock: 4,
      eventOnly: true,
      categories: [{ id: 10, name: "Candele di soia", slug: "candele" }],
    });
    expect(isEventOnlyId(p.id)).toBe(true);
    expect(eventProductRowId(p.id)).toBe(7);
  });

  it("categoria nuova e pezzi assenti = 0 (mai 'sempre vendibile')", () => {
    const p = toEventOnlyProduct(row({ category: "Edizione Città" }), new Map());
    expect(p.categories).toEqual([{ id: 0, name: "Edizione Città", slug: "edizione-citta" }]);
    expect(p.eventStock).toBe(0);
  });

  it("propone le categorie presenti senza doppioni", () => {
    const prods = [
      { categories: [{ id: 1, name: "Diffusori", slug: "d" }] },
      { categories: [{ id: 2, name: "Candele", slug: "c" }] },
      { categories: [{ id: 0, name: "candele", slug: "c" }] },
      { categories: [] },
    ] as unknown as PosProduct[];
    expect(categoryChoices(prods)).toEqual(["Candele", "Diffusori"]);
  });

  it("valida i campi del modulo", () => {
    expect(
      parseEventProductInput(
        { category: " Natale ", name: " Stella ", price: "12,50", qty: "3" },
        true,
      ),
    ).toEqual({
      ok: true,
      value: { category: "Natale", name: "Stella", priceCents: 1250, qty: 3 },
    });
    expect(parseEventProductInput({ category: "", name: "x", price: "1", qty: "1" }, true).ok).toBe(
      false,
    );
    expect(parseEventProductInput({ category: "a", name: "", price: "1", qty: "1" }, true).ok).toBe(
      false,
    );
    expect(
      parseEventProductInput({ category: "a", name: "b", price: "0", qty: "1" }, true).ok,
    ).toBe(false);
    expect(
      parseEventProductInput({ category: "a", name: "b", price: "1", qty: "-1" }, true).ok,
    ).toBe(false);
    expect(parseEventProductInput({ category: "a", name: "b", price: "1", qty: "" }, true).ok).toBe(
      false,
    );
    // In modifica i pezzi non servono
    expect(parseEventProductInput({ category: "a", name: "b", price: "1" }, false)).toEqual({
      ok: true,
      value: { category: "a", name: "b", priceCents: 100, qty: null },
    });
  });

  it("si creano con i pezzi al banco, si modificano e si eliminano per evento", async () => {
    const db = createTestDb();
    const id = await addEventProduct(db, "e1", {
      category: "Natale",
      name: "Stella",
      priceCents: 1000,
      qty: 5,
    });
    expect(id).toBeLessThan(0);
    expect((await getEventStock(db, "e1")).get(id)).toBe(5);
    expect(await listEventProducts(db, "e2")).toEqual([]);

    await updateEventProduct(db, "e1", eventProductRowId(id), {
      category: "Natale",
      name: "Stella cometa",
      priceCents: 1200,
    });
    const [p] = await eventOnlyProducts(db, "e1", await getEventStock(db, "e1"));
    expect(p).toMatchObject({ id, name: "Stella cometa", priceCents: 1200, eventStock: 5 });

    expect(await eventProductHasSales(db, id)).toBe(false);
    db.raw.exec(
      `INSERT INTO sales (id, event_id, event_name, created_at, payment, subtotal_cents,
         discount_cents, total_cents, stock_plan)
       VALUES ('s1', 'e1', 'Evento', '2026-12-03T10:00:00Z', 'contanti', 1200, 0, 1200, '{}')`,
    );
    db.raw.exec(
      `INSERT INTO sale_lines (sale_id, product_id, name, qty, unit_price_cents, discount_cents,
         total_cents, manage_stock, counted) VALUES ('s1', ${id}, 'Stella', 1, 1200, 0, 1200, 0, 1)`,
    );
    expect(await eventProductHasSales(db, id)).toBe(true);

    await deleteEventProduct(db, "e1", eventProductRowId(id));
    expect(await listEventProducts(db, "e1")).toEqual([]);
    expect((await getEventStock(db, "e1")).has(id)).toBe(false);
  });

  it("al carico i pezzi vanno sempre indicati e non servono permessi WooCommerce", () => {
    const p = toEventOnlyProduct(row(), new Map([[-7, 2]]));
    const writable = (id: number) => id < 0;
    expect(
      planLoad([{ id: -7, eventStock: null, expectedTotal: null }], [p], writable).errors,
    ).toEqual(["Candela di Natale: indica quanti pezzi porti (anche 0)."]);
    expect(
      planLoad([{ id: -7, eventStock: 6, expectedTotal: null }], [p], writable).updates,
    ).toEqual([{ id: -7, eventStock: 6 }]);
  });
});
