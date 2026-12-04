-- Step 32: prezzo consigliato e prezzo minimo in promozione.
-- Il margine minimo degli avvisi diventa il margine del prezzo consigliato (70%);
-- in più il margine sotto cui non scendere in promozione (50%).
ALTER TABLE cost_settings RENAME COLUMN min_margin_pct TO target_margin_pct;
ALTER TABLE cost_settings ADD COLUMN promo_margin_pct REAL NOT NULL DEFAULT 50;
UPDATE cost_settings SET target_margin_pct = 70 WHERE id = 1;
