import { describe, expect, it } from "vitest";
import { createTestDb } from "./sqlite-test";

// Migrazione 0025: materie prime con categoria e giacenza, righe di formula su voce o categoria.
describe("migrazione 0025 (materie prime e formule)", () => {
  it("assegna le categorie dai codici e trasforma la fragranza in riga di categoria", () => {
    const db = createTestDb({ before: "0025" });
    const item = db.raw.prepare(
      `INSERT INTO cost_items (code, name, unit, pack_qty, pack_price_cents, updated_at)
       VALUES (?, ?, ?, 1000, 1000, '2026-01-01')`,
    );
    item.run("cera_soia_sp50", "Cera", "g");
    item.run("fragranza", "Fragranza (media)", "g");
    item.run("bicchiere_30cl", "Bicchiere", "pz");
    item.run(null, "Voce mia", "pz");
    item.run("stoppino_e_adesivo", "Stoppino", "pz");
    db.raw.exec(
      `INSERT INTO cost_products (code, name, sale_price_cents, updated_at)
         VALUES ('candela', 'Candela', 2000, '2026-01-01');
       INSERT INTO cost_recipe_lines (product_id, item_id, qty) VALUES (1, 1, 180), (1, 2, 18), (1, 3, 1);`,
    );

    db.migrateRest();

    expect(
      db.raw.prepare("SELECT name, category, stock_qty FROM cost_items ORDER BY id").all(),
    ).toEqual([
      { name: "Cera", category: "altro", stock_qty: 0 },
      { name: "Fragranza (media)", category: "fragranza", stock_qty: 0 },
      { name: "Bicchiere", category: "packaging", stock_qty: 0 },
      { name: "Voce mia", category: "altro", stock_qty: 0 },
      { name: "Stoppino", category: "accessori", stock_qty: 0 },
    ]);
    expect(
      db.raw
        .prepare("SELECT product_id, item_id, category, qty FROM cost_recipe_lines ORDER BY id")
        .all(),
    ).toEqual([
      { product_id: 1, item_id: 1, category: null, qty: 180 },
      // la 0025 la rende riga di categoria, la 0026 (applicata dopo) la riporta sulla voce Fragranza
      { product_id: 1, item_id: 2, category: null, qty: 18 },
      { product_id: 1, item_id: 3, category: null, qty: 1 },
    ]);
  });

  it("una riga ha la voce oppure la categoria, mai tutte e due", () => {
    const db = createTestDb();
    db.raw.exec(
      `INSERT INTO cost_items (name, unit, pack_qty, pack_price_cents, updated_at)
         VALUES ('Cera', 'g', 1, 1, 'x');
       INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('C', 100, 'x');`,
    );
    const ins = db.raw.prepare(
      "INSERT INTO cost_recipe_lines (product_id, item_id, category, qty) VALUES (1, ?, ?, 1)",
    );
    expect(() => ins.run(1, "fragranza")).toThrow();
    expect(() => ins.run(null, null)).toThrow();
    ins.run(null, "fragranza");
    expect(() => ins.run(null, "fragranza")).toThrow(); // stessa categoria due volte
  });

  it("categoria e motivo del movimento fuori elenco rifiutati", () => {
    const db = createTestDb();
    expect(() =>
      db.raw.exec(
        `INSERT INTO cost_items (name, unit, pack_qty, pack_price_cents, updated_at, category)
         VALUES ('X', 'g', 1, 1, 'x', 'boh')`,
      ),
    ).toThrow();
    db.raw.exec(
      `INSERT INTO cost_items (name, unit, pack_qty, pack_price_cents, updated_at) VALUES ('X', 'g', 1, 1, 'x')`,
    );
    db.raw.exec(
      `INSERT INTO material_movements (item_id, delta, reason, created_at) VALUES (1, -5, 'uso_altro', 'x')`,
    );
    expect(() =>
      db.raw.exec(
        `INSERT INTO material_movements (item_id, delta, reason, created_at) VALUES (1, -5, 'boh', 'x')`,
      ),
    ).toThrow();
  });
});
