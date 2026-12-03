-- Prodotti venduti solo a un evento, che non esistono su WooCommerce (Step 24).
-- In cassa hanno id negativo (-id) e i pezzi al banco stanno in event_stock con quell'id.
-- Non vengono mai scritti su WooCommerce.
CREATE TABLE event_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  created_at TEXT NOT NULL,
  created_by INTEGER
);

CREATE INDEX event_products_event ON event_products (event_id);
