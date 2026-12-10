# Produzione rifatta, archivio Fragranze e Margini a mano (Step 43) – design

Data: 2026-12-11 · Stato: approvato a voce da Andrea, in attesa di revisione della spec scritta

Sostituisce il design "materie prime con formati d'acquisto" annotato il 2026-12-10 nello Step 43 della TODO, che non si fa più.

## Scopo

Pianificare la produzione in modo semplice: scegliere cosa fare, vedere quanto serve secondo le formule e quanta fragranza manca, ricevere consigli su cosa produrre con le fragranze in casa. I margini diventano un calcolo con costi scritti a mano, senza dipendere da giacenze o fornitori.

**Fatto quando**:

- Margini calcola costo e margini dalle formule di Produzione e da un costo per voce scritto a mano in Margini.
- L'archivio **Fragranze** conserva per ogni fragranza nome in cassa, nome originale, fornitore, link, uso e giacenza in grammi.
- In Produzione il calcolatore dice quanto serve per _N_ pezzi di un prodotto con una fragranza dell'archivio, e "Aggiungi" lo mette in un piano salvato e condiviso.
- Il riepilogo del piano dice quanta fragranza manca rispetto alla giacenza e quanto serve del resto.
- I consigli mostrano cosa si può fare con le fragranze in casa e quali fondi finire.

## Decisioni prese con Andrea

1. **Margini a mano**: un **costo per voce, valido per tutti i prodotti** (es. cera 48,80 € per 5 kg, fragranza 12,68 cent/g, bicchiere 2 €), scritto e modificato **solo in Margini**. Margini non legge più prezzi, giacenze o fornitori da nessun'altra parte.
2. **Le formule restano in Produzione** e sono **condivise con Margini**: le quantità per pezzo vengono dalle formule, i costi dalle voci di Margini.
3. I valori attuali di Margini restano validi: le voci di oggi conservano confezione e prezzo. La fragranza torna a una voce unica **"Fragranza" a 12,68 cent/g** (il valore prima dell'eliminazione della voce media del 2026-12-10).
4. **Archivio fragranze in una pagina sua**, `/fragranze`, terza voce figlia di Statistiche (Statistiche · Margini · Produzione · **Fragranze**).
5. **Giacenza solo per le fragranze**, in grammi, nell'archivio. Cera, alcool e packaging non hanno giacenza: il riepilogo ne dà solo il totale.
6. **Piano di produzione salvato** su D1: uno solo, condiviso fra Andrea e Gilda.
7. **Consigli**: (A) cosa si può fare con le fragranze in giacenza; (B) fondi da finire.
8. **Spariscono dall'interfaccia**: "Cosa posso produrre", "Ho prodotto…", lo storico dei movimenti, le giacenze di cera, alcool e packaging, la griglia "Da ordinare" con il piano nell'indirizzo. Le tabelle `productions` e `material_movements` restano su D1, non usate.
9. **Regole di lavoro**: ramo separato, prova sul server locale con il D1 locale; niente push su `main`, deploy o migrazione online finché Andrea non l'ha visto e dato l'ok.

## Dati – migrazione 0026

### `fragrances` (nuova) = archivio

- `id INTEGER PRIMARY KEY AUTOINCREMENT`
- `name TEXT NOT NULL UNIQUE`: come Andrea la chiama (nome in cassa)
- `original_name TEXT`: nome del fornitore
- `supplier TEXT`, `url TEXT`
- `uses TEXT NOT NULL DEFAULT 'entrambi' CHECK (uses IN ('candele', 'spray', 'entrambi'))`
- `stock_g REAL NOT NULL DEFAULT 0`: giacenza in grammi, può essere 0
- `note TEXT`, `updated_at TEXT NOT NULL`, `updated_by INTEGER`

### Passaggio delle 45 fragranze da `cost_items`

Le voci `cost_items` con `category = 'fragranza'` e `code LIKE 'app-%'` diventano righe di `fragrances`:

- `name`, `supplier`, `url`, `stock_g = stock_qty`.
- `original_name`: il testo dopo `Nome originale: ` nella nota, fino al primo `·`. Se la nota non ha quella forma (perché Andrea l'ha modificata), resta vuoto.
- `uses`: dalla nota, `Usata per: candele` → `candele`, `Usata per: spray` → `spray`, `Usata per: candele e spray` → `entrambi`. Altrimenti `entrambi`.
- `note`: la nota originale; se la voce aveva un prezzo (`pack_price_cents > 0`) si aggiunge `Prezzo: 6,34 € per 50 g`, così l'informazione non si perde.
- Poi quelle voci si eliminano da `cost_items`. Prima la migrazione stacca i riferimenti: `productions.fragrance_item_id` → NULL; i loro `material_movements` si eliminano (le tabelle non si usano più).

Su D1 locale e online i dati sono gli stessi (stesso script del 2026-12-09), quindi la migrazione dà lo stesso risultato. Il test della migrazione copre anche le note modificate.

### Voci di costo (`cost_items`, ciò che resta)

- Restano le voci di oggi: cera, alcool, acqua, bicchiere, bottiglia, tubo, stoppini, palo santo. Più una voce **"Fragranza"** ricreata con `code = 'fragranza'`, categoria `fragranza`, `pack_qty = 100`, `pack_price_cents = 1268`, unità `g`.
- L'interfaccia usa solo nome, unità, confezione (`pack_qty`), prezzo (`pack_price_cents`) e nota. `stock_qty`, `supplier`, `url` e `category` restano nella tabella ma l'interfaccia non li mostra. `category` serve solo a riconoscere la voce Fragranza.
- La voce Fragranza non si può eliminare: è il segnaposto della fragranza nelle formule.

### Formule (`cost_products`, `cost_recipe_lines`)

- Le righe generiche (`category = 'fragranza'`) diventano righe sulla voce **Fragranza** (`item_id`), con la stessa quantità. Dopo la migrazione non esistono più righe generiche. La colonna `category` resta, senza uso.
- La **riga fragranza** di una formula è la riga la cui voce ha `category = 'fragranza'`: nel calcolatore la sua quantità si applica alla fragranza scelta dall'archivio, in Margini vale il costo della voce Fragranza.
- `cost_products.kind TEXT NOT NULL DEFAULT 'altro' CHECK (kind IN ('candela', 'spray', 'altro'))` (nuova): serve a filtrare le fragranze per uso. La migrazione la assegna da `code` (`candela` → candela, `spray` → spray, il resto altro); si cambia nelle Formule.

### `production_plan` (nuova) = piano condiviso

- `id INTEGER PRIMARY KEY AUTOINCREMENT`
- `product_id` → `cost_products(id) ON DELETE CASCADE`
- `fragrance_id` → `fragrances(id) ON DELETE SET NULL`, nullable (prodotti senza riga fragranza, es. palo santo)
- `qty INTEGER NOT NULL CHECK (qty > 0)`
- `created_at`, `created_by`, `updated_at`, `updated_by`
- UNIQUE `(product_id, fragrance_id)`: "Aggiungi" su una combinazione già presente **somma** i pezzi. In SQLite NULL ≠ NULL nell'UNIQUE, quindi per i prodotti senza fragranza la somma la fa il repository.
- Una riga che aveva una fragranza poi eliminata (`fragrance_id` NULL su un prodotto con riga fragranza) compare con l'avviso "fragranza eliminata: scegline un'altra".

## Logica (funzioni pure, testate)

- **Fabbisogno** (`planNeeds`): per prodotto + fragranza + pezzi, quantità per voce = quantità per pezzo × pezzi, arrotondata **per eccesso** all'unità intera sul totale della voce (come oggi). La riga fragranza va sulla fragranza scelta.
- **Riepilogo del piano**:
  - **Fragranze**: per ognuna, serve (somma delle righe del piano), ha (`stock_g`), **manca** = max(0, serve − ha), con fornitore e link.
  - **Altre voci**: totale che serve e, per comodità, le confezioni corrispondenti (`ceil(totale / pack_qty)`), senza giacenza.
  - Righe con errori (prodotto senza formula, fragranza eliminata, fragranza mancante) in un elenco a parte, senza bloccare il resto.
- **Filtro per uso**: per un prodotto `candela` le fragranze con uso candele o entrambi; per `spray` spray o entrambi; per `altro` tutte. Un prodotto senza riga fragranza non chiede la fragranza.
- **Consigli A – cosa puoi fare con quello che hai**: per ogni fragranza con `stock_g > 0` e per ogni prodotto compatibile con il suo uso che ha la riga fragranza, pezzi = `floor(stock_g / quantità fragranza per pezzo)`. Conta **solo la fragranza** (cera e packaging non hanno giacenza), sulla giacenza attuale, senza togliere il piano. Ordinate per pezzi, decrescente.
- **Consigli B – fondi da finire**: fragranze con `stock_g > 0` che bastano per **meno di 4 pezzi** del prodotto compatibile con la quantità per pezzo più piccola. Quelle sotto 1 pezzo si segnalano come "non basta per un pezzo" (es. "Ambra 8 g").

## Schermate

Tutte usano `Page`, `PageHeader`, `Section` e le preferenze UI in vigore (pulsanti outline sui riquadri colorati, pulsanti sotto il testo su telefono, input da 16 px, nessuno spostamento di layout ai clic).

### Produzione (`/produzione`, rifatta da capo)

1. **Calcolatore**: prodotto → fragranza (solo se la formula ha la riga fragranza; solo quelle adatte, con i grammi in casa accanto al nome) → pezzi. Il fabbisogno appare subito sotto (es. _fragranza 90 g, ne hai 240 g ✓ · cera 995 g · 6 bicchieri · 6 stoppini_); se la fragranza non basta, lo dice. Pulsante **Aggiungi al piano**.
2. **Piano e da ordinare**: le righe del piano (prodotto · fragranza · pezzi), con pezzi modificabili e "Togli"; **Svuota piano** con conferma. Sotto il riepilogo: prima le fragranze (serve, hai, **manca**, fornitore e link), poi le altre voci (totale e confezioni). Collegamento alla versione stampabile.
3. **Consigli**: due elenchi brevi, A e B; vuoti se non ci sono giacenze, con l'invito a scriverle in Fragranze.
4. **Formule**, chiuse in fondo: come oggi (nome, tipo candela/spray/altro, righe e quantità; la riga fragranza è la voce Fragranza). Le voci si scelgono fra quelle di Margini.

Pagina stampabile `/produzione/lista`: legge il piano salvato (non più dall'indirizzo); data, righe del piano, fragranze da ordinare per fornitore con link scritti per intero, altre voci; pulsante "Stampa / salva PDF" nascosto in stampa.

### Fragranze (`/fragranze`, nuova)

- Ricerca per nome (anche originale) e filtro **Tutte / Candele / Spray**.
- Ogni riga: nome in cassa, nome originale, fornitore con link, uso, **giacenza in grammi** (campo che si salva da solo, come quello di oggi in Giacenze).
- Aggiungi e modifica (tutti i campi) ed elimina con conferma. Una fragranza usata nel piano si può eliminare: la riga del piano resta con l'avviso.

### Margini (`/margini`)

- In alto **Voci di costo**: nome, unità, confezione, prezzo e nota; aggiungi, modifica, elimina (solo se nessuna formula la usa; mai la voce Fragranza). Le azioni si spostano qui da Produzione.
- Le schede dei prodotti come oggi, con i costi dalle voci e le quantità dalle formule. La riga fragranza si chiama semplicemente "Fragranza".
- Il testo in cima non rimanda più a Produzione per i prezzi: dice che le quantità vengono dalle formule di Produzione.

### Menu

Statistiche → Statistiche · Margini · Produzione · **Fragranze**. Visibile anche senza evento attivo.

## Operazioni (azioni server)

Ogni scrittura registra l'operatore (`currentUser()`); errori imprevisti → `systemLog()`. Nessuna scrittura su WooCommerce, niente `withStockLock`.

- Fragranze: aggiungi, modifica, elimina, imposta giacenza.
- Piano: aggiungi (somma se esiste), cambia pezzi, togli riga, svuota.
- Voci di costo: aggiungi, modifica, elimina (con i controlli sopra).
- Formule: come oggi, più il tipo del prodotto.

## Codice che si toglie

Componenti e azioni di Produzione non più usati: schede "Cosa posso produrre", modulo "Ho prodotto…", storico movimenti, lista materie prime con giacenze, griglia "Da ordinare" con `?piano=`, guida iniziale legata alle giacenze. Con loro le funzioni di `materials.ts` e `materials-repo.ts` che servivano solo a quelli (produzioni, movimenti, giacenze, pezzi realizzabili) e i loro test. `npm run costs:import` resta, ma non crea più fragranze o giacenze.

## Limiti Cloudflare

Nessuna nuova dipendenza; calcoli su poche decine di righe. `npm run cf:size` riportato nel commit.

## Verifiche

- Test unitari: fabbisogno e arrotondamenti, riepilogo del piano (manca, somma di righe con la stessa fragranza, errori), filtro per uso, consigli A e B (soglie, fragranze senza giacenza, prodotti senza riga fragranza), costi di Margini dalle voci.
- Test repository su D1 locale: piano (somma su "Aggiungi", anche senza fragranza; svuota), fragranze (giacenza, eliminazione con riga nel piano), voci (eliminazione bloccata se usata, Fragranza non eliminabile).
- Test della migrazione 0026: fragranze spostate con nome originale, uso e prezzo nella nota; note modificate gestite; voce Fragranza ricreata; righe generiche convertite; `kind` assegnato; riferimenti staccati.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run format:check`, `npm run cf:size`.
- Screenshot a 390 e 1440 px in locale con un utente temporaneo; pagina stampabile in anteprima di stampa.
- Prova di Andrea sul server locale prima di qualsiasi passaggio online.

## Fuori dallo scopo

- Formati d'acquisto multipli e lista della spesa che sceglie i formati (Step 43 precedente).
- Giacenze di cera, alcool e packaging; registrazione delle produzioni.
- Consigli basati sulle vendite e ritocco automatico del piano.
- Prezzi nell'archivio fragranze (restano nella nota).
