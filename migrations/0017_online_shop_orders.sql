-- Step 29: elenco degli ordini del negozio online per anno (diversa da online_orders, che
-- registra gli ordini online gestiti durante un evento) (copia da WooCommerce, rinnovata
-- ogni settimana o a richiesta). Solo ordini pagati: in lavorazione, completati, in sospeso,
-- rimborsati. Il netto (totale − spedizione − tasse − rimborsi) sommato dà il totale dell'anno.
CREATE TABLE online_shop_orders (
  id INTEGER PRIMARY KEY,         -- id WooCommerce
  year INTEGER NOT NULL,
  number TEXT NOT NULL,
  created_at TEXT NOT NULL,       -- data dell'ordine (ora del negozio), ISO
  status TEXT NOT NULL,
  total_cents INTEGER NOT NULL,
  shipping_cents INTEGER NOT NULL,
  tax_cents INTEGER NOT NULL,
  refunded_cents INTEGER NOT NULL, -- positivo
  customer TEXT
);

CREATE INDEX online_shop_orders_year ON online_shop_orders (year, created_at);

-- I totali salvati prima di questo step non hanno l'elenco degli ordini: si rileggono al primo accesso
DELETE FROM online_sales_years;
