-- Step 30: totale effettivo degli ordini del negozio online. Per ogni ordine anche lo sconto
-- (già escluso dal totale, solo da mostrare) e il metodo di pagamento.
-- Totale effettivo = totale − spedizione − tasse − rimborsi; sommato dà il totale dell'anno.
ALTER TABLE online_shop_orders ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE online_shop_orders ADD COLUMN payment_method TEXT;

-- Gli ordini salvati prima di questo step non hanno sconto e metodo: si rileggono al primo accesso
DELETE FROM online_sales_years;
