-- Stato dei controlli periodici (recupero degli ordini online, webhook WooCommerce).
-- Chiave → valore testuale (numeri, date ISO o JSON).
CREATE TABLE sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
