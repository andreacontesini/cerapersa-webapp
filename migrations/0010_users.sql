-- Operatori della cassa: ognuno con nome utente e password propri (Step 15).
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,              -- sempre minuscolo
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,                -- "pbkdf2-sha256$iterazioni$sale$hash" (base64)
  must_change_password INTEGER NOT NULL DEFAULT 0, -- 1 = password provvisoria
  session_version INTEGER NOT NULL DEFAULT 1, -- +1 a ogni cambio password: le altre sessioni decadono
  created_at TEXT NOT NULL,
  created_by INTEGER,
  last_login_at TEXT
);

-- Chi ha fatto cosa (id dell'utente; null per i dati precedenti a questo step)
ALTER TABLE sales ADD COLUMN created_by INTEGER;
ALTER TABLE sales ADD COLUMN cancelled_by INTEGER;
ALTER TABLE sales ADD COLUMN payment_changed_by INTEGER;
ALTER TABLE sales ADD COLUMN payment_changed_at TEXT;
ALTER TABLE event_expenses ADD COLUMN created_by INTEGER;
