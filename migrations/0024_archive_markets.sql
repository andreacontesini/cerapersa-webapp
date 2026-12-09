-- Step 41: i mercatini prima dell'app uno per uno (dai fogli di Andrea), con i pezzi venduti.
-- Prendono il posto delle voci "Mercatini prima dell'app" di archive_entries, dove restano solo
-- le voci senza mercatini (es. conto vendita). Per l'archivio conta solo l'anno.
CREATE TABLE archive_markets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  gross_cents INTEGER NOT NULL,        -- lordo, decorazioni escluse
  spent_cents INTEGER,                 -- spese, se annotate (dal 2026)
  created_at TEXT NOT NULL
);

CREATE INDEX archive_markets_year ON archive_markets (year);

-- Pezzi venduti per prodotto (nessun importo: nei fogli c'è solo il totale del cliente)
CREATE TABLE archive_market_items (
  market_id INTEGER NOT NULL REFERENCES archive_markets (id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('candele', 'spray', 'altro')),
  product TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  PRIMARY KEY (market_id, category, product)
);

-- Prodotti degli ordini del negozio online (JSON: [{ productId, name, qty }]), per i pezzi
-- venduti per prodotto e categoria. Le copie salvate prima non li hanno: si rileggono.
ALTER TABLE online_shop_orders ADD COLUMN items TEXT;
DELETE FROM online_sales_years;
