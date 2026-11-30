-- Vendite della cassa (al posto degli ordini WooCommerce)
CREATE TABLE sales (
  number INTEGER PRIMARY KEY AUTOINCREMENT, -- numero progressivo mostrato in cassa
  id TEXT NOT NULL UNIQUE,                  -- id della vendita generato nel browser (contro i doppioni)
  event_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  created_at TEXT NOT NULL,                 -- ISO 8601 UTC
  payment TEXT NOT NULL CHECK (payment IN ('contanti', 'sumup')),
  subtotal_cents INTEGER NOT NULL,
  discount_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  cash_received_cents INTEGER,
  customer_email TEXT,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
  cancelled_at TEXT,
  stock_plan TEXT NOT NULL,                 -- JSON: valori finali di giacenze e pezzi al banco
  stock_applied INTEGER NOT NULL DEFAULT 0  -- 1 quando WooCommerce è stato aggiornato
);

CREATE INDEX sales_event ON sales (event_id, created_at);

CREATE TABLE sale_lines (
  sale_id TEXT NOT NULL REFERENCES sales (id),
  product_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price_cents INTEGER NOT NULL,
  discount_type TEXT CHECK (discount_type IN ('amount', 'percent')),
  discount_value INTEGER,
  discount_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  manage_stock INTEGER NOT NULL,            -- 1 se la giacenza WooCommerce è gestita
  counted INTEGER NOT NULL,                 -- 1 se i pezzi al banco erano contati
  PRIMARY KEY (sale_id, product_id)
);
