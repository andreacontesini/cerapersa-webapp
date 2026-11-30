-- Eventi (mercatini): in programma, attivo (uno solo) o concluso.
-- L'evento attivo è scritto anche nei prodotti (_cp_event), che restano il riferimento per le vendite.
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  date TEXT NOT NULL,            -- ISO "2026-12-08"
  location TEXT,
  status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'closed')),
  created_at TEXT NOT NULL,
  activated_at TEXT,
  closed_at TEXT
);

CREATE INDEX events_status_date ON events (status, date);
