-- Nome e cognome del cliente (facoltativi) e stato dell'invio a Brevo
ALTER TABLE sales ADD COLUMN customer_first_name TEXT;
ALTER TABLE sales ADD COLUMN customer_last_name TEXT;
-- null: da inviare (se c'è l'email); 'synced': inviato; 'error': da ritentare
ALTER TABLE sales ADD COLUMN brevo_status TEXT;
ALTER TABLE sales ADD COLUMN brevo_error TEXT;
ALTER TABLE sales ADD COLUMN brevo_synced_at TEXT;
