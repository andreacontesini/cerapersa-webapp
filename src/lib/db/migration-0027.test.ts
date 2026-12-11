import { describe, expect, it } from "vitest";
import { createTestDb } from "./sqlite-test";

// Migrazione 0027: magazzino unico, formule per candele e spray, produzione unica.
// Valori di esempio, non i dati veri.
function seeded() {
  const db = createTestDb({ before: "0027" });
  const r = db.raw;
  const item = r.prepare(
    `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, note, updated_at)
     VALUES (?, ?, ?, ?, 1000, 1000, ?, '2026-01-01')`,
  );
  item.run("cera_soia_sp50", "Cera di soia SP50", "altro", "g", "5 kg a 40 €");
  item.run("alcool_96", "Alcool 96°", "altro", "ml", null);
  item.run("bicchiere_30cl", "Bicchiere 30 cl", "packaging", "pz", null);
  item.run("palo_santo_stick", "Palo santo (stick)", "altro", "stick", null);
  item.run(null, "Adesivi stoppini", "accessori", "pz", null);
  const id = (code: string) =>
    (r.prepare("SELECT id FROM cost_items WHERE code = ?").get(code) as { id: number }).id;
  const fragranza = id("fragranza"); // creata dalla 0026
  r.exec(
    `INSERT INTO cost_products (code, name, sale_price_cents, kind, sort, updated_at) VALUES
       ('candela', 'Candela', 2400, 'candela', 0, 'x'),
       ('spray', 'Spray ambiente', 1400, 'spray', 1, 'x'),
       ('palo_santo', 'Palo santo', 500, 'altro', 2, 'x');`,
  );
  const prod = (code: string) =>
    (r.prepare("SELECT id FROM cost_products WHERE code = ?").get(code) as { id: number }).id;
  const line = r.prepare(
    "INSERT INTO cost_recipe_lines (product_id, item_id, qty) VALUES (?, ?, ?)",
  );
  line.run(prod("candela"), id("cera_soia_sp50"), 182.26);
  line.run(prod("candela"), fragranza, 16.4);
  line.run(prod("candela"), id("bicchiere_30cl"), 1);
  line.run(prod("spray"), fragranza, 23);
  line.run(prod("spray"), id("alcool_96"), 152);
  line.run(prod("palo_santo"), id("palo_santo_stick"), 3);
  const frag = r.prepare(
    `INSERT INTO fragrances (name, original_name, supplier, url, uses, stock_g, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'x')`,
  );
  frag.run(
    "Ambra",
    "Ambre Gris",
    "Fornitore A",
    "https://esempio.it/a",
    "candele",
    8,
    "Famiglia: Ambrato · Prezzo da inserire",
  );
  frag.run(
    "Caffè",
    "Caffè",
    "Fornitore B",
    null,
    "candele",
    0,
    "Famiglia: Gourmand · Prezzo: 6,48 € per 50 g",
  );
  frag.run("Mare", null, null, null, "spray", 70, null);
  const ambra = (
    r.prepare("SELECT id FROM fragrances WHERE name = 'Ambra'").get() as { id: number }
  ).id;
  r.exec(
    `INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, updated_at) VALUES
       (${prod("candela")}, ${ambra}, 6, 'x', 'x'),
       (${prod("palo_santo")}, NULL, 2, 'x', 'x');`,
  );
  db.migrateRest();
  return db;
}

describe("migrazione 0027 (magazzino)", () => {
  it("copia fragranze e voci senza prezzi né palo santo", () => {
    const db = seeded();
    expect(
      db.raw
        .prepare(
          "SELECT name, category, unit, uses, stock_qty, original_name, note FROM stock_items ORDER BY category, name",
        )
        .all(),
    ).toEqual([
      {
        name: "Adesivi stoppini",
        category: "accessori",
        unit: "pz",
        uses: "entrambi",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
      {
        name: "Bicchiere 30 cl",
        category: "accessori",
        unit: "pz",
        uses: "candele",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
      {
        name: "Ambra",
        category: "fragranze",
        unit: "g",
        uses: "candele",
        stock_qty: 8,
        original_name: "Ambre Gris",
        note: "Famiglia: Ambrato",
      },
      {
        name: "Caffè",
        category: "fragranze",
        unit: "g",
        uses: "candele",
        stock_qty: 0,
        original_name: "Caffè",
        note: "Famiglia: Gourmand",
      },
      {
        name: "Mare",
        category: "fragranze",
        unit: "g",
        uses: "spray",
        stock_qty: 70,
        original_name: null,
        note: null,
      },
      {
        name: "Alcool 96°",
        category: "ingredienti",
        unit: "ml",
        uses: "spray",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
      {
        name: "Cera di soia SP50",
        category: "ingredienti",
        unit: "g",
        uses: "candele",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
    ]);
  });

  it("copia le formule di candela e spray con il posto fragranza", () => {
    const db = seeded();
    expect(
      db.raw
        .prepare(
          `SELECT f.kind, s.name, f.qty FROM stock_formula_lines f
           LEFT JOIN stock_items s ON s.id = f.item_id ORDER BY f.kind, f.qty`,
        )
        .all(),
    ).toEqual([
      { kind: "candela", name: "Bicchiere 30 cl", qty: 1 },
      { kind: "candela", name: null, qty: 16.4 },
      { kind: "candela", name: "Cera di soia SP50", qty: 182.26 },
      { kind: "spray", name: null, qty: 23 },
      { kind: "spray", name: "Alcool 96°", qty: 152 },
    ]);
  });

  it("copia il piano senza palo santo", () => {
    const db = seeded();
    expect(
      db.raw
        .prepare(
          "SELECT p.kind, s.name, p.qty FROM stock_plan p JOIN stock_items s ON s.id = p.fragrance_id",
        )
        .all(),
    ).toEqual([{ kind: "candela", name: "Ambra", qty: 6 }]);
  });

  it("vincoli: nomi senza maiuscole doppi, giacenza non negativa, una sola fragranza per formula", () => {
    const db = seeded();
    const add = (name: string, stock = 0) =>
      db.raw
        .prepare(
          "INSERT INTO stock_items (name, category, unit, stock_qty, updated_at) VALUES (?, 'accessori', 'pz', ?, 'x')",
        )
        .run(name, stock);
    expect(() => add("ambra")).toThrow();
    expect(() => add("Nuovo", -1)).toThrow();
    expect(() =>
      db.raw.exec(
        "INSERT INTO stock_formula_lines (kind, item_id, qty) VALUES ('candela', NULL, 5)",
      ),
    ).toThrow();
  });

  it("database nuovo: tabelle vuote", () => {
    const db = createTestDb();
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM stock_items").get()).toEqual({ n: 0 });
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM stock_formula_lines").get()).toEqual({ n: 0 });
  });
});
