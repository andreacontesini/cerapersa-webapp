-- Step 28: l'archivio diventa un elenco di voci per anno (mercatini di prima dell'app,
-- conti vendita, ...) e si tiene una copia dei totali annui del negozio online.
CREATE TABLE archive_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  label TEXT NOT NULL,
  gross_cents INTEGER NOT NULL CHECK (gross_cents >= 0),
  events_count INTEGER CHECK (events_count >= 0), -- mercatini compresi nella voce; null = nessuno
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX archive_entries_year ON archive_entries (year);

INSERT INTO archive_entries (year, label, gross_cents, events_count, note, created_at)
SELECT year, 'Mercatini prima dell''app', gross_cents, events_count, note, updated_at
FROM archive_totals;

DROP TABLE archive_totals;

-- Negozio online: vendite nette per anno lette da WooCommerce (reports/sales), copia su D1
CREATE TABLE online_sales_years (
  year INTEGER PRIMARY KEY,
  net_sales_cents INTEGER NOT NULL,
  orders_count INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL -- ms
);
