-- Spese di un evento (costo dello stand, benzina, ...) per il bilancio finale
CREATE TABLE event_expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL,
  label TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  created_at TEXT NOT NULL
);

CREATE INDEX event_expenses_event ON event_expenses (event_id);
