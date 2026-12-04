-- Costi di produzione e prezzi consigliati (Step 31).
-- Dati veri solo su D1: si caricano con `npm run costs:import` e si modificano dalla pagina Costi.
-- Importi in centesimi interi, IVA inclusa (senza P.IVA e in forfettario l'IVA non si recupera).

-- Voci di costo: materie prime e componenti, con il prezzo della confezione.
CREATE TABLE cost_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- chiave del file costi-produzione.json (null per le voci create dall'app)
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('g', 'ml', 'pz', 'stick')),
  pack_qty REAL NOT NULL CHECK (pack_qty > 0),
  pack_price_cents INTEGER NOT NULL CHECK (pack_price_cents >= 0),
  supplier TEXT,
  url TEXT,
  note TEXT,
  updated_at TEXT NOT NULL,
  updated_by INTEGER
);

-- Tipi di prodotto con il prezzo di vendita (non legati a WooCommerce).
CREATE TABLE cost_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  sale_price_cents INTEGER NOT NULL CHECK (sale_price_cents > 0),
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  updated_by INTEGER
);

-- Ricetta: quanto di ogni voce serve per un pezzo venduto.
CREATE TABLE cost_recipe_lines (
  product_id INTEGER NOT NULL REFERENCES cost_products (id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES cost_items (id),
  qty REAL NOT NULL CHECK (qty > 0),
  PRIMARY KEY (product_id, item_id)
);

-- Parametri per tasse stimate e avvisi (una sola riga).
CREATE TABLE cost_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  -- regime su cui si calcolano avvisi e prezzo consigliato
  regime TEXT NOT NULL DEFAULT 'privato' CHECK (regime IN ('privato', 'forfettario')),
  coefficient_pct REAL NOT NULL DEFAULT 67,
  tax_pct REAL NOT NULL DEFAULT 15,
  contributions_pct REAL NOT NULL DEFAULT 0,
  min_margin_pct REAL NOT NULL DEFAULT 60,
  updated_at TEXT,
  updated_by INTEGER
);

INSERT INTO cost_settings (id) VALUES (1);
