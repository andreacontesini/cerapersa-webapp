-- Ordini online elaborati durante un evento (una sola volta per ordine)
CREATE TABLE online_orders (
  order_id INTEGER PRIMARY KEY,
  order_number TEXT NOT NULL,
  event_id TEXT NOT NULL,
  -- pending: preso in carico; applied: pezzi al banco aggiornati; reverted: ordine annullato
  state TEXT NOT NULL CHECK (state IN ('pending', 'applied', 'reverted')),
  -- JSON: pezzi presi dal banco per prodotto { idProdotto: pezzi }
  taken_from_event TEXT NOT NULL,
  -- JSON: valori finali dei pezzi al banco { idProdotto: pezzi } (riapplicabili senza danni)
  targets TEXT NOT NULL,
  processed_at TEXT NOT NULL,
  reverted_at TEXT
);

-- Avvisi per la cassa: pezzi da mettere da parte o da rimettere al banco
CREATE TABLE online_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  order_number TEXT NOT NULL,
  customer_name TEXT,
  product_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  kind TEXT NOT NULL CHECK (kind IN ('set_aside', 'return')),
  event_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  handled_at TEXT
);

CREATE INDEX online_alerts_open ON online_alerts (event_id, handled_at);
