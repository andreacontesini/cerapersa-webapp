-- Step 43: archivio fragranze, piano di produzione condiviso, tipo del prodotto.
-- Le fragranze escono da cost_items (che resta l'elenco delle voci di costo di Margini);
-- la fragranza nei costi torna una voce unica a 12,68 cent/g.

CREATE TABLE fragrances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- come la chiama Andrea (nome in cassa)
  name TEXT NOT NULL UNIQUE,
  original_name TEXT,
  supplier TEXT,
  url TEXT,
  uses TEXT NOT NULL DEFAULT 'entrambi' CHECK (uses IN ('candele', 'spray', 'entrambi')),
  stock_g REAL NOT NULL DEFAULT 0,
  note TEXT,
  updated_at TEXT NOT NULL,
  updated_by INTEGER
);

-- Note scritte dallo script del 2026-12-09: "Nome originale: X · Usata per: Y · …".
-- Se la nota ha un'altra forma, nome originale vuoto e uso "entrambi".
INSERT INTO fragrances (name, original_name, supplier, url, uses, stock_g, note, updated_at, updated_by)
SELECT
  name,
  CASE WHEN note LIKE 'Nome originale: %' THEN
    CASE WHEN instr(substr(note, 17), ' · ') > 0
      THEN substr(note, 17, instr(substr(note, 17), ' · ') - 1)
      ELSE substr(note, 17) END
  END,
  supplier,
  url,
  CASE
    WHEN note LIKE '%Usata per: candele e spray%' THEN 'entrambi'
    WHEN note LIKE '%Usata per: candele%' THEN 'candele'
    WHEN note LIKE '%Usata per: spray%' THEN 'spray'
    ELSE 'entrambi'
  END,
  stock_qty,
  CASE WHEN pack_price_cents > 0 THEN
    COALESCE(note || ' · ', '') || 'Prezzo: ' ||
    printf('%d,%02d', pack_price_cents / 100, pack_price_cents % 100) || ' € per ' ||
    printf('%g', pack_qty) || ' ' || unit
  ELSE note END,
  updated_at,
  updated_by
FROM cost_items
WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza');

-- Nome originale e uso hanno ora i loro campi: li tolgo dalla nota, che tiene il resto.
UPDATE fragrances SET note = NULLIF(trim(
  replace(replace(replace(replace(replace(replace(note,
    'Nome originale: ' || COALESCE(original_name, '') || ' · ', ''),
    'Usata per: candele e spray', ''),
    'Usata per: candele', ''),
    'Usata per: spray', ''),
    ' ·  · ', ' · '),
    'Nome originale: ' || COALESCE(original_name, ''), ''),
  ' ·'), '');

-- Riferimenti alle fragranze spostate: le tabelle di produzioni e movimenti non si usano più.
UPDATE productions SET fragrance_item_id = NULL WHERE fragrance_item_id IN (
  SELECT id FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza'));
DELETE FROM material_movements WHERE item_id IN (
  SELECT id FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza'));
DELETE FROM cost_recipe_lines WHERE item_id IN (
  SELECT id FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza'));
DELETE FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza');

-- Voce unica "Fragranza" per i costi (eliminata il 2026-12-10, valore di allora)
INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, note, updated_at)
SELECT 'fragranza', 'Fragranza', 'fragranza', 'g', 100, 1268,
  'Costo medio di una fragranza, uguale per tutte', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE NOT EXISTS (SELECT 1 FROM cost_items WHERE code = 'fragranza');

-- Le righe generiche "fragranza" diventano righe sulla voce Fragranza
UPDATE cost_recipe_lines
SET item_id = (SELECT id FROM cost_items WHERE code = 'fragranza'), category = NULL
WHERE category = 'fragranza';

-- Tipo del prodotto, per proporre solo le fragranze adatte
ALTER TABLE cost_products ADD COLUMN kind TEXT NOT NULL DEFAULT 'altro'
  CHECK (kind IN ('candela', 'spray', 'altro'));
UPDATE cost_products
SET kind = CASE code WHEN 'candela' THEN 'candela' WHEN 'spray' THEN 'spray' ELSE 'altro' END;

-- Piano di produzione condiviso (uno solo)
CREATE TABLE production_plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES cost_products (id) ON DELETE CASCADE,
  fragrance_id INTEGER REFERENCES fragrances (id) ON DELETE SET NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  created_at TEXT NOT NULL,
  created_by INTEGER,
  updated_at TEXT NOT NULL,
  updated_by INTEGER,
  UNIQUE (product_id, fragrance_id)
);
