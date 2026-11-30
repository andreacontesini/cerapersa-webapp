-- Copia del catalogo della cassa (prodotti ed evento attivo), per pagine veloci.
-- Si legge da qui e si aggiorna in background; le operazioni che scrivono rileggono WooCommerce.
CREATE TABLE catalog_cache (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL,          -- JSON: { products, event, testMode }
  fetched_at INTEGER NOT NULL  -- millisecondi
);
