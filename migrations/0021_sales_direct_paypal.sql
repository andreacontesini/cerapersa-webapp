-- Step 33: vendite dirette (fuori da mercatini e sito) e pagamento PayPal.
-- SQLite non permette di cambiare un CHECK: la tabella sales si ricostruisce con gli stessi
-- dati e gli stessi numeri. sale_lines punta a sales(id): le sue righe si mettono da parte e si
-- rimettono dopo (eliminare sales con righe collegate violerebbe il vincolo).
CREATE TABLE sale_lines_copy AS SELECT * FROM sale_lines;
DELETE FROM sale_lines;

CREATE TABLE sales_new (
  number INTEGER PRIMARY KEY AUTOINCREMENT, -- numero progressivo mostrato in cassa
  id TEXT NOT NULL UNIQUE,                  -- id della vendita generato nel browser (contro i doppioni)
  event_id TEXT NOT NULL,                   -- per le vendite dirette: 'diretta'
  event_name TEXT NOT NULL,
  created_at TEXT NOT NULL,                 -- ISO 8601 UTC
  payment TEXT NOT NULL CHECK (payment IN ('contanti', 'sumup', 'paypal')),
  subtotal_cents INTEGER NOT NULL,
  discount_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  cash_received_cents INTEGER,
  customer_email TEXT,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
  cancelled_at TEXT,
  stock_plan TEXT NOT NULL,                 -- JSON: valori finali di giacenze e pezzi al banco
  stock_applied INTEGER NOT NULL DEFAULT 0, -- 1 quando WooCommerce è stato aggiornato
  cancel_plan TEXT,
  customer_first_name TEXT,
  customer_last_name TEXT,
  brevo_status TEXT,
  brevo_error TEXT,
  brevo_synced_at TEXT,
  created_by INTEGER,
  cancelled_by INTEGER,
  payment_changed_by INTEGER,
  payment_changed_at TEXT,
  -- mercatino: vendita a un evento; diretta: vendita a mercatino spento (amici, consegne a mano)
  channel TEXT NOT NULL DEFAULT 'mercatino' CHECK (channel IN ('mercatino', 'diretta'))
);

INSERT INTO sales_new (
  number, id, event_id, event_name, created_at, payment, subtotal_cents, discount_cents,
  total_cents, cash_received_cents, customer_email, status, cancelled_at, stock_plan,
  stock_applied, cancel_plan, customer_first_name, customer_last_name, brevo_status, brevo_error,
  brevo_synced_at, created_by, cancelled_by, payment_changed_by, payment_changed_at
)
SELECT
  number, id, event_id, event_name, created_at, payment, subtotal_cents, discount_cents,
  total_cents, cash_received_cents, customer_email, status, cancelled_at, stock_plan,
  stock_applied, cancel_plan, customer_first_name, customer_last_name, brevo_status, brevo_error,
  brevo_synced_at, created_by, cancelled_by, payment_changed_by, payment_changed_at
FROM sales;

DROP TABLE sales;
ALTER TABLE sales_new RENAME TO sales;

INSERT INTO sale_lines SELECT * FROM sale_lines_copy;
DROP TABLE sale_lines_copy;

CREATE INDEX sales_event ON sales (event_id, created_at);
CREATE INDEX sales_channel ON sales (channel, created_at);
