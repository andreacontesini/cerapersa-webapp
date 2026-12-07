-- Step 36: vendite dirette con pagamento in futuro (consegna oggi, pagamento più avanti).
-- In attesa di pagamento: pay_later = 1 e paid_at vuoto. "Pagamento ottenuto" scrive paid_at,
-- paid_by e il metodo usato davvero.
ALTER TABLE sales ADD COLUMN pay_later INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN paid_at TEXT;
ALTER TABLE sales ADD COLUMN paid_by INTEGER;
