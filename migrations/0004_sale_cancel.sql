-- Annullamento delle vendite: valori finali di giacenze e pezzi al banco da ripristinare.
-- Salvati prima di scrivere su WooCommerce, così un nuovo tentativo riscrive gli stessi valori.
ALTER TABLE sales ADD COLUMN cancel_plan TEXT;
