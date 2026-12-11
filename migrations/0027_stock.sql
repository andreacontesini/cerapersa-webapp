-- Step 44: magazzino unico senza prezzi, una formula per candele e una per spray, produzione unica.
-- Le tabelle degli Step 42-43 (cost_*, fragrances, production_plan, productions,
-- material_movements) restano su D1 ma l'app non le usa più.

CREATE TABLE stock_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('ingredienti', 'accessori', 'fragranze')),
  unit TEXT NOT NULL CHECK (unit IN ('g', 'ml', 'pz')),
  uses TEXT NOT NULL DEFAULT 'entrambi' CHECK (uses IN ('candele', 'spray', 'entrambi')),
  stock_qty REAL NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  original_name TEXT,
  supplier TEXT,
  url TEXT,
  note TEXT,
  updated_at TEXT NOT NULL,
  updated_by INTEGER
);

CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES stock_items (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('arrivo', 'correzione', 'produzione')),
  delta REAL NOT NULL,
  stock_after REAL NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  created_by INTEGER
);
CREATE INDEX stock_movements_item ON stock_movements (item_id, id);

-- Una formula per tipo: item_id NULL è il posto della fragranza (scelta nel calcolatore).
CREATE TABLE stock_formula_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('candela', 'spray')),
  item_id INTEGER REFERENCES stock_items (id) ON DELETE RESTRICT,
  qty REAL NOT NULL CHECK (qty > 0),
  UNIQUE (kind, item_id)
);
CREATE UNIQUE INDEX stock_formula_one_fragrance ON stock_formula_lines (kind) WHERE item_id IS NULL;

CREATE TABLE stock_plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('candela', 'spray')),
  fragrance_id INTEGER NOT NULL REFERENCES stock_items (id) ON DELETE CASCADE,
  qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 9999),
  created_at TEXT NOT NULL,
  created_by INTEGER,
  updated_at TEXT NOT NULL,
  updated_by INTEGER,
  UNIQUE (kind, fragrance_id)
);

-- Fragranze dall'archivio dello Step 43. Dalla nota si tolgono i prezzi (niente prezzi dallo Step 44):
-- "Prezzo: …" è sempre l'ultima parte (la 0026 lo aggiungeva in fondo), "Prezzo da inserire" ovunque.
INSERT INTO stock_items (name, category, unit, uses, stock_qty, original_name, supplier, url, note,
  updated_at, updated_by)
SELECT name, 'fragranze', 'g', uses, MAX(stock_g, 0), NULLIF(trim(original_name), ''), supplier, url,
  NULLIF(trim(replace(replace(replace(
    CASE WHEN instr(note, 'Prezzo: ') > 0 THEN substr(note, 1, instr(note, 'Prezzo: ') - 1) ELSE note END,
    'Prezzo da inserire', ''), ' ·  · ', ' · '), ' ·  · ', ' · '), ' ·'), ''),
  updated_at, updated_by
FROM fragrances;

-- Le altre voci, tranne gli stick di palo santo: giacenza da zero, nessuna nota (erano note sui prezzi).
-- Uso ricavato dalle formule: solo candela → candele, solo spray → spray, altrimenti entrambi.
INSERT INTO stock_items (name, category, unit, uses, stock_qty, updated_at)
SELECT i.name,
  CASE WHEN i.code IN ('cera_soia_sp50', 'alcool_96', 'acqua_demineralizzata') THEN 'ingredienti'
    ELSE 'accessori' END,
  CASE WHEN i.unit = 'stick' THEN 'pz' ELSE i.unit END,
  CASE
    WHEN EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                 WHERE l.item_id = i.id AND p.kind = 'candela')
     AND NOT EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                     WHERE l.item_id = i.id AND p.kind = 'spray') THEN 'candele'
    WHEN EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                 WHERE l.item_id = i.id AND p.kind = 'spray')
     AND NOT EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                     WHERE l.item_id = i.id AND p.kind = 'candela') THEN 'spray'
    ELSE 'entrambi' END,
  0, i.updated_at
FROM cost_items i
WHERE i.category <> 'fragranza' AND (i.code IS NULL OR i.code <> 'palo_santo_stick');

-- Formule: il primo prodotto (per ordine) di tipo candela e di tipo spray. La riga sulla voce
-- Fragranza (o una riga generica) diventa il posto fragranza; le altre puntano alla voce copiata.
INSERT INTO stock_formula_lines (kind, item_id, qty)
SELECT p.kind,
  CASE WHEN l.item_id IS NULL OR ci.category = 'fragranza' THEN NULL
    ELSE (SELECT s.id FROM stock_items s WHERE s.name = ci.name AND s.category <> 'fragranze') END,
  l.qty
FROM cost_recipe_lines l
JOIN cost_products p ON p.id = l.product_id
LEFT JOIN cost_items ci ON ci.id = l.item_id
WHERE p.kind IN ('candela', 'spray')
  AND p.id = (SELECT p2.id FROM cost_products p2 WHERE p2.kind = p.kind ORDER BY p2.sort, p2.id LIMIT 1)
  AND (l.item_id IS NULL OR ci.category = 'fragranza'
       OR EXISTS (SELECT 1 FROM stock_items s WHERE s.name = ci.name AND s.category <> 'fragranze'));

-- Produzione: le righe di candele e spray con una fragranza.
INSERT INTO stock_plan (kind, fragrance_id, qty, created_at, updated_at)
SELECT p.kind, s.id, MIN(SUM(pp.qty), 9999), MIN(pp.created_at), MAX(pp.updated_at)
FROM production_plan pp
JOIN cost_products p ON p.id = pp.product_id
JOIN fragrances f ON f.id = pp.fragrance_id
JOIN stock_items s ON s.name = f.name AND s.category = 'fragranze'
WHERE p.kind IN ('candela', 'spray')
GROUP BY p.kind, s.id;
