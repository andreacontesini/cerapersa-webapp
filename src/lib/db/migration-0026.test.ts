import { describe, expect, it } from "vitest";
import { createTestDb } from "./sqlite-test";

// Migrazione 0026: archivio fragranze, piano di produzione, tipo del prodotto.
describe("migrazione 0026 (fragranze e piano)", () => {
  function before() {
    const db = createTestDb({ before: "0026" });
    const item = db.raw.prepare(
      `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, supplier, url,
         note, stock_qty, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01')`,
    );
    item.run("cera_soia_sp50", "Cera", "altro", "g", 5000, 4000, "Fornitore A", null, null, 0);
    item.run(
      "app-1",
      "Lavanda",
      "fragranza",
      "g",
      50,
      634,
      "Fornitore B",
      "https://esempio.it/lavanda",
      "Nome originale: Lavender Dream · Usata per: candele · Famiglia: Floreale",
      15,
    );
    item.run(
      "app-2",
      "Mare",
      "fragranza",
      "g",
      100,
      0,
      "Fornitore C",
      null,
      "Nome originale: Sea Salt · Usata per: spray · Prezzo da inserire",
      0,
    );
    item.run(
      "app-3",
      "Bosco",
      "fragranza",
      "g",
      100,
      0,
      null,
      null,
      "Nome originale: Forest · Usata per: candele e spray",
      40.5,
    );
    item.run("app-4", "Scritta a mano", "fragranza", "g", 100, 0, null, null, "Nota mia", 0);
    item.run(null, "Senza codice", "fragranza", "g", 100, 0, null, null, null, 0);
    db.raw.exec(
      `INSERT INTO cost_products (code, name, sale_price_cents, updated_at) VALUES
         ('candela', 'Candela', 2000, 'x'), ('spray', 'Spray', 1800, 'x'), ('palo_santo', 'Palo', 500, 'x');
       INSERT INTO cost_recipe_lines (product_id, item_id, category, qty) VALUES
         (1, 1, NULL, 180), (1, NULL, 'fragranza', 16.4), (2, NULL, 'fragranza', 23);
       INSERT INTO productions (product_id, fragrance_item_id, qty, created_at) VALUES (1, 2, 3, 'x');
       INSERT INTO material_movements (item_id, delta, reason, created_at) VALUES (2, 15, 'correzione', 'x');`,
    );
    return db;
  }

  it("sposta le fragranze nell'archivio con nome originale, uso, giacenza e prezzo nella nota", () => {
    const db = before();
    db.migrateRest();
    expect(
      db.raw
        .prepare(
          "SELECT name, original_name, supplier, url, uses, stock_g, note FROM fragrances ORDER BY name",
        )
        .all(),
    ).toEqual([
      {
        name: "Bosco",
        original_name: "Forest",
        supplier: null,
        url: null,
        uses: "entrambi",
        stock_g: 40.5,
        note: "Nome originale: Forest · Usata per: candele e spray",
      },
      {
        name: "Lavanda",
        original_name: "Lavender Dream",
        supplier: "Fornitore B",
        url: "https://esempio.it/lavanda",
        uses: "candele",
        stock_g: 15,
        note: "Nome originale: Lavender Dream · Usata per: candele · Famiglia: Floreale · Prezzo: 6,34 € per 50 g",
      },
      {
        name: "Mare",
        original_name: "Sea Salt",
        supplier: "Fornitore C",
        url: null,
        uses: "spray",
        stock_g: 0,
        note: "Nome originale: Sea Salt · Usata per: spray · Prezzo da inserire",
      },
      {
        name: "Scritta a mano",
        original_name: null,
        supplier: null,
        url: null,
        uses: "entrambi",
        stock_g: 0,
        note: "Nota mia",
      },
      {
        name: "Senza codice",
        original_name: null,
        supplier: null,
        url: null,
        uses: "entrambi",
        stock_g: 0,
        note: null,
      },
    ]);
  });

  it("lascia solo le voci di costo, ricrea la Fragranza e converte le righe generiche", () => {
    const db = before();
    db.migrateRest();
    const items = db.raw
      .prepare(
        "SELECT id, code, name, category, pack_qty, pack_price_cents FROM cost_items ORDER BY id",
      )
      .all() as { id: number; code: string; name: string }[];
    expect(items.map((i) => i.name)).toEqual(["Cera", "Fragranza"]);
    expect(items[1]).toMatchObject({
      code: "fragranza",
      category: "fragranza",
      pack_qty: 100,
      pack_price_cents: 1268,
    });
    expect(
      db.raw
        .prepare("SELECT product_id, item_id, category, qty FROM cost_recipe_lines ORDER BY id")
        .all(),
    ).toEqual([
      { product_id: 1, item_id: items[0].id, category: null, qty: 180 },
      { product_id: 1, item_id: items[1].id, category: null, qty: 16.4 },
      { product_id: 2, item_id: items[1].id, category: null, qty: 23 },
    ]);
    expect(db.raw.prepare("SELECT fragrance_item_id FROM productions").all()).toEqual([
      { fragrance_item_id: null },
    ]);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM material_movements").get()).toEqual({ n: 0 });
    expect(db.raw.prepare("SELECT code, kind FROM cost_products ORDER BY id").all()).toEqual([
      { code: "candela", kind: "candela" },
      { code: "spray", kind: "spray" },
      { code: "palo_santo", kind: "altro" },
    ]);
  });

  it("non duplica la voce Fragranza se esiste già", () => {
    const db = createTestDb({ before: "0026" });
    db.raw.exec(
      `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, updated_at)
       VALUES ('fragranza', 'Fragranza media', 'fragranza', 'g', 100, 1300, 'x')`,
    );
    db.migrateRest();
    expect(db.raw.prepare("SELECT name, pack_price_cents FROM cost_items").all()).toEqual([
      { name: "Fragranza media", pack_price_cents: 1300 },
    ]);
  });

  it("vincoli: uso, tipo e pezzi del piano", () => {
    const db = createTestDb();
    expect(() =>
      db.raw.exec(`INSERT INTO fragrances (name, uses, updated_at) VALUES ('X', 'boh', 'x')`),
    ).toThrow();
    db.raw.exec(`INSERT INTO fragrances (name, updated_at) VALUES ('X', 'x')`);
    // nome doppio
    expect(() =>
      db.raw.exec(`INSERT INTO fragrances (name, updated_at) VALUES ('X', 'x')`),
    ).toThrow();
    expect(() =>
      db.raw.exec(
        `INSERT INTO cost_products (name, sale_price_cents, updated_at, kind) VALUES ('P', 1, 'x', 'boh')`,
      ),
    ).toThrow();
    db.raw.exec(
      `INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('P', 1, 'x')`,
    );
    expect(() =>
      db.raw.exec(
        `INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, updated_at)
         VALUES (1, 1, 0, 'x', 'x')`,
      ),
    ).toThrow();
  });

  it("piano: prodotto eliminato → riga eliminata; fragranza eliminata → fragranza vuota", () => {
    const db = createTestDb();
    db.raw.exec(
      `INSERT INTO fragrances (name, updated_at) VALUES ('X', 'x');
       INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('P', 1, 'x'), ('Q', 1, 'x');
       INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, updated_at)
         VALUES (1, 1, 2, 'x', 'x'), (2, 1, 3, 'x', 'x');
       DELETE FROM fragrances WHERE id = 1;
       DELETE FROM cost_products WHERE id = 2;`,
    );
    expect(
      db.raw.prepare("SELECT product_id, fragrance_id, qty FROM production_plan").all(),
    ).toEqual([{ product_id: 1, fragrance_id: null, qty: 2 }]);
  });
});
