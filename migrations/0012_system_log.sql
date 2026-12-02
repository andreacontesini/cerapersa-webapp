-- Registro di sistema (pagina Registro): cosa succede dietro le quinte ed errori.
-- Ordini online, webhook, Brevo, controlli periodici, errori del server. Tenuto 60 giorni.
CREATE TABLE system_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,                                          -- ISO 8601 UTC
  level TEXT NOT NULL CHECK (level IN ('info', 'warn', 'error')),
  source TEXT NOT NULL,                                      -- ordini | webhook | brevo | controlli | cassa | server
  message TEXT NOT NULL,
  detail TEXT                                                -- dettaglio tecnico facoltativo
);

CREATE INDEX system_log_at ON system_log (at);
