-- Step 39: prenotazioni (solo a mercatino spento). I pezzi prenotati escono subito dalla giacenza
-- WooCommerce; al ritiro la prenotazione diventa una vendita diretta senza scalare di nuovo.
-- Ogni scrittura su WooCommerce salva prima i valori finali (piano), così un nuovo tentativo
-- riscrive gli stessi valori senza scalare o rimettere due volte.
CREATE TABLE reservations (
  id TEXT PRIMARY KEY,                -- generato nel browser (contro i doppioni)
  number INTEGER NOT NULL UNIQUE,     -- numero progressivo mostrato
  created_at TEXT NOT NULL,
  created_by INTEGER,
  customer_name TEXT NOT NULL,
  note TEXT,
  pickup_on TEXT,                     -- giorno previsto del ritiro (AAAA-MM-GG), facoltativo
  lines TEXT NOT NULL,                -- JSON: righe come nel carrello (prodotto, nome, prezzo, pezzi, sconto)
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'picked_up', 'cancelled')),
  stock_plan TEXT NOT NULL,           -- JSON: giacenze finali alla creazione
  stock_applied INTEGER NOT NULL DEFAULT 0,
  edit_plan TEXT,                     -- JSON: modifica in corso (giacenze finali)
  edit_lines TEXT,                    -- JSON: righe dopo la modifica in corso
  cancel_plan TEXT,                   -- JSON: giacenze finali dell'annullamento
  updated_at TEXT,
  updated_by INTEGER,
  closed_at TEXT,
  closed_by INTEGER,
  sale_id TEXT                        -- vendita diretta nata dal ritiro
);

CREATE INDEX reservations_status ON reservations (status, pickup_on);
