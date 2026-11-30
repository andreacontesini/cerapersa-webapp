-- Pezzi al banco per evento (prima erano nel metadato _cp_event_stock dei prodotti).
-- Riga assente = prodotto non contato (per i prodotti senza giacenza gestita: sempre vendibile).
CREATE TABLE event_stock (
  event_id TEXT NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty >= 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (event_id, product_id)
);

-- Un solo evento attivo alla volta
CREATE UNIQUE INDEX events_one_active ON events (status) WHERE status = 'active';
