-- Un'operazione sulle giacenze alla volta (Step 17): vendita, annullamento, carico, chiusura
-- dell'evento e ordini online prendono il blocco "stock" prima di leggere e scrivere.
CREATE TABLE locks (
  name TEXT PRIMARY KEY,
  token TEXT NOT NULL,         -- chi lo tiene (id casuale dell'operazione)
  user_name TEXT,              -- operatore, per l'avviso sull'altro dispositivo
  operation TEXT NOT NULL,     -- sale | cancel | load | close | online
  acquired_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL  -- ms: scaduto = libero (dispositivo bloccato o rete persa a metà)
);
