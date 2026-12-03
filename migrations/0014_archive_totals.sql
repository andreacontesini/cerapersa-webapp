-- Archivio: incassi lordi per anno dei mercatini di prima dell'app (Step 25).
-- Si sommano ai mercatini registrati in cassa nelle Statistiche; il netto non è noto.
CREATE TABLE archive_totals (
  year INTEGER PRIMARY KEY CHECK (year BETWEEN 2000 AND 2100),
  gross_cents INTEGER NOT NULL CHECK (gross_cents >= 0),
  note TEXT,
  updated_at TEXT NOT NULL,
  updated_by INTEGER
);
