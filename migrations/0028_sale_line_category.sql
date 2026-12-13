-- Step 47: categoria dei prodotti personalizzati della vendita diretta (scelta in cassa),
-- per le statistiche. NULL per tutte le altre righe: la categoria arriva da WooCommerce o dal
-- prodotto dell'evento. Solo una colonna in più: le casse aperte con la versione di prima
-- continuano a funzionare.
ALTER TABLE sale_lines ADD COLUMN category TEXT CHECK (category IN ('candele', 'spray', 'altro'));
