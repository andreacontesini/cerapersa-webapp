-- Step 42: materie prime con giacenza, formule con righe generiche, produzioni e movimenti.
-- cost_items diventa l'anagrafica delle materie prime della pagina Produzione.
ALTER TABLE cost_items ADD COLUMN category TEXT NOT NULL DEFAULT 'altro' CHECK (category IN (
  'fragranza', 'packaging', 'accessori', 'altro'));
-- giacenza nell'unità della voce (g, ml, pz, stick); può andare sotto zero dopo una produzione forzata
ALTER TABLE cost_items ADD COLUMN stock_qty REAL NOT NULL DEFAULT 0;

-- Categorie delle voci caricate da costi-produzione.json (stessa tabella in scripts/import-costs.mjs)
UPDATE cost_items SET category = CASE code
  WHEN 'fragranza' THEN 'fragranza'
  WHEN 'bicchiere_30cl' THEN 'packaging'
  WHEN 'tubo_cartone_candela' THEN 'packaging'
  WHEN 'bottiglia_spray_250ml' THEN 'packaging'
  WHEN 'stoppino_e_adesivo' THEN 'accessori'
  ELSE 'altro' END
WHERE code IS NOT NULL;

-- SQLite non cambia vincoli: la tabella delle ricette si ricostruisce.
-- Una riga punta a una voce precisa oppure a una categoria (es. "fragranza: 18 g").
CREATE TABLE cost_recipe_lines_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES cost_products (id) ON DELETE CASCADE,
  item_id INTEGER REFERENCES cost_items (id),
  category TEXT CHECK (category IS NULL OR category IN (
    'fragranza', 'packaging', 'accessori', 'altro')),
  qty REAL NOT NULL CHECK (qty > 0),
  CHECK ((item_id IS NULL) <> (category IS NULL)),
  UNIQUE (product_id, item_id),
  UNIQUE (product_id, category)
);

-- La vecchia voce "fragranza" (media dei fornitori) diventa la riga generica della categoria
INSERT INTO cost_recipe_lines_new (product_id, item_id, category, qty)
SELECT l.product_id,
       CASE WHEN i.code = 'fragranza' THEN NULL ELSE l.item_id END,
       CASE WHEN i.code = 'fragranza' THEN 'fragranza' ELSE NULL END,
       l.qty
FROM cost_recipe_lines l JOIN cost_items i ON i.id = l.item_id
ORDER BY l.product_id, l.item_id;

DROP TABLE cost_recipe_lines;
ALTER TABLE cost_recipe_lines_new RENAME TO cost_recipe_lines;

-- Produzioni registrate (annullabili)
CREATE TABLE productions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES cost_products (id),
  fragrance_item_id INTEGER REFERENCES cost_items (id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  created_at TEXT NOT NULL,
  created_by INTEGER,
  cancelled_at TEXT,
  cancelled_by INTEGER
);
CREATE INDEX productions_created ON productions (created_at);

-- Ogni variazione di giacenza, con segno, nell'unità della voce
CREATE TABLE material_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES cost_items (id) ON DELETE CASCADE,
  delta REAL NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('arrivo', 'correzione', 'uso_altro', 'produzione', 'annullo_produzione')),
  production_id INTEGER REFERENCES productions (id),
  note TEXT,
  created_at TEXT NOT NULL,
  created_by INTEGER
);
CREATE INDEX material_movements_created ON material_movements (created_at);
CREATE INDEX material_movements_item ON material_movements (item_id);
CREATE INDEX material_movements_production ON material_movements (production_id);
