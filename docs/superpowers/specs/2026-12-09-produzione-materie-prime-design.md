# Formule e ordini materie prime (Step 42) – design

Data: 2026-12-09 · Stato: approvato a voce da Andrea, in attesa di revisione della spec scritta

## Scopo

Sapere sempre quanta materia prima c'è e quante candele, spray (e pacchetti di palo santo) di ogni profumo si possono produrre; preparare gli ordini ai fornitori senza dimenticare nulla; tenere aggiornate le giacenze a ogni produzione.

**Fatto quando**: inserite una volta le giacenze, ogni produzione registrata le scala da sola; la pagina mostra per ogni formula e fragranza i pezzi realizzabili con il collo di bottiglia; da un piano di produzione si ottiene una lista della spesa stampabile, per fornitore, in confezioni acquistabili; la pagina Margini (ex Costi) ricava i suoi costi da queste materie prime.

## Decisioni prese con Andrea

1. La nuova sezione è **la fonte dei dati** delle materie prime e delle formule; **Margini (ex Costi) le legge** e per le righe generiche usa la media della categoria.
2. Registrare una produzione **scala solo le materie prime**: nessuna scrittura su WooCommerce (eventuale collegamento in uno step futuro).
3. La lista della spesa nasce da un **piano di produzione**; in più la pagina mostra sempre **quanto si può produrre con la giacenza attuale**.
4. Lista della spesa come **pagina stampabile / PDF** (stampa di Safari), nessuna nuova dipendenza.
5. Arrivo merce con **carico manuale per voce** e **correzione della giacenza**; ogni movimento resta nello storico.
6. **Arrotondamento prudente**: ogni quantità ricavata dalle formule (fabbisogno di una produzione o di un piano, quantità scalate dalla giacenza, lista della spesa) si arrotonda **per eccesso all'unità intera** (g, ml, pz, stick), sul totale della voce: meglio che avanzi un po' di fragranza che rischiare di non averne. I pezzi realizzabili si arrotondano invece **per difetto**.
7. La pagina **Costi si rinomina Margini** (voce di menu, titolo, rotta `/margini`); `/costi` rimanda a `/margini` così i collegamenti salvati funzionano ancora.

## Pagina e menu

- Rotta `/produzione`, titolo "Formule e ordini materie prime". Voce figlia di **Statistiche** accanto a Margini, etichetta **Produzione**; visibile anche senza evento attivo.
- Usa `Page`, `PageHeader`, `Section` (`src/components/layout/page.tsx`) e le preferenze UI in vigore (pulsanti outline sui riquadri colorati, input da 16 px, nessuno spostamento di layout ai clic).
- Sezioni, in quest'ordine:
  1. **Quanto posso produrre**
  2. **Registra produzione** (con le ultime produzioni annullabili)
  3. **Materie prime** (raggruppate per categoria, con giacenza, Arrivato, Correggi, Modifica)
  4. **Formule**
  5. **Piano e lista della spesa**
  6. **Storico movimenti** (chiuso, si apre al clic)
- Pagina stampabile `/produzione/lista?…` con il piano nei parametri dell'indirizzo e CSS di stampa.

## Dati – migrazione 0025

### `cost_items` = anagrafica materie prime

Colonne aggiunte:

- `category TEXT NOT NULL DEFAULT 'altro'` con CHECK fra: `fragranza`, `packaging`, `accessori`, `altro` (Fragranze, Packaging, Accessori, Altro: scelta di Andrea). Etichette italiane in `src/lib/material-categories.ts`.
- `stock_qty REAL NOT NULL DEFAULT 0`: giacenza nell'unità della voce (`g`, `ml`, `pz`, `stick`); può essere negativa (vedi Produzione).

La migrazione assegna la categoria alle voci esistenti tramite `code` (`fragranza` → fragranza; `bicchiere_30cl`, `tubo_cartone_candela`, `bottiglia_spray_250ml` → packaging; `stoppino_e_adesivo` → accessori); le altre restano `altro`. Gli adesivi e i flyer, oggi non presenti come voci separate, li aggiunge Andrea dall'app.

### `cost_recipe_lines` ricostruita (formule)

Nuova forma:

- `id INTEGER PRIMARY KEY AUTOINCREMENT`
- `product_id` → `cost_products(id) ON DELETE CASCADE`
- `item_id` → `cost_items(id)`, nullable
- `category TEXT`, nullable
- `qty REAL NOT NULL CHECK (qty > 0)`
- CHECK: esattamente uno fra `item_id` e `category` valorizzato
- UNIQUE `(product_id, item_id)` e UNIQUE `(product_id, category)`

Copia delle righe esistenti: le righe che puntano alla voce con `code = 'fragranza'` diventano righe di categoria `fragranza` con la stessa quantità; le altre restano su voce. La vecchia voce "fragranza" (media) **resta** fra le materie prime finché Andrea non la elimina dopo aver inserito i profumi veri; fino ad allora compare come una fragranza qualsiasi.

Nella prima versione solo la categoria `fragranza` si usa come riga generica nell'interfaccia delle formule; il modello accetta qualsiasi categoria per non dover migrare di nuovo.

### `material_movements` (nuova)

- `id`, `item_id` → `cost_items(id) ON DELETE CASCADE`, `delta REAL NOT NULL` (con segno, nell'unità della voce)
- `reason TEXT NOT NULL CHECK (reason IN ('arrivo','correzione','produzione','annullo_produzione'))`
- `production_id` → `productions(id)`, nullable
- `note TEXT`, `created_at TEXT NOT NULL`, `created_by INTEGER`
- Indice su `(created_at)` e su `(item_id)`. Tenuto per sempre (volumi minimi).

### `productions` (nuova)

- `id`, `product_id` → `cost_products(id)`, `fragrance_item_id` → `cost_items(id)` nullable (formule senza riga di categoria fragranza, es. palo santo)
- `qty INTEGER NOT NULL CHECK (qty > 0)`
- `created_at`, `created_by`, `cancelled_at`, `cancelled_by`

Ogni scrittura registra l'operatore (`currentUser()`) come nel resto dell'app. I dati veri restano solo su D1; test e segnaposto usano valori di esempio.

## Logica (`src/lib/materials.ts`, funzioni pure)

- **Fabbisogno di una formula**: per una formula e una fragranza scelta, elenco `(item_id, qty per pezzo)`; la riga di categoria `fragranza` si risolve nella fragranza scelta. Una formula con riga fragranza richiede la scelta.
- **Pezzi realizzabili** per formula × fragranza = minimo su ogni riga di `floor(giacenza / qty)` (0 se la giacenza è ≤ 0). Restituisce anche la voce limitante e, per le formule con fragranza, i pezzi realizzabili **senza** la fragranza (massimo complessivo della formula).
- **Piano → lista della spesa**: somma dei fabbisogni di tutte le righe del piano per voce; `manca = max(0, fabbisogno − giacenza)`; `confezioni = ceil(manca / pack_qty)`; `costo = confezioni × pack_price_cents`. Raggruppata per fornitore (voci senza fornitore in "Senza fornitore"), con link, totale per fornitore e totale generale. Le voci già sufficienti si elencano a parte come "già in casa".
- **Media di categoria per Costi**: media semplice del costo per unità (`pack_price_cents / pack_qty`) delle voci della categoria con prezzo > 0; se non ce ne sono, costo 0 con avviso "nessuna voce nella categoria" nella scheda.
- Unità: si confrontano solo voci e righe con la stessa unità della voce (la riga di categoria usa l'unità delle sue voci; se una categoria contiene unità diverse, la formula mostra un errore e quella combinazione non si calcola).

## Operazioni (azioni server in `src/app/(cassa)/produzione/actions.ts`, repository in `src/lib/materials-repo.ts`)

- **Materie prime**: aggiungi, modifica (nome, categoria, unità, confezione, prezzo, fornitore, link, nota), elimina solo se non usata da formule né da produzioni. Le azioni di modifica delle voci si **spostano** da Costi a qui.
- **Arrivato**: quantità in confezioni (predefinito) o nell'unità della voce; scrive un movimento `arrivo` e aggiorna `stock_qty` nello stesso `batch` D1.
- **Correggi giacenza**: valore contato; scrive un movimento `correzione` con la differenza.
- **Registra produzione**: formula + fragranza (se richiesta) + pezzi. Se una voce non basta, la risposta elenca cosa manca e il modulo chiede conferma ("Registra comunque"); confermata, la giacenza può andare sotto zero e compare in rosso. Scrive `productions` + un movimento `produzione` per voce + aggiornamenti di `stock_qty` in un unico `batch`.
- **Annulla produzione** (con conferma): segna `cancelled_at`/`cancelled_by` e scrive i movimenti inversi `annullo_produzione`. Si mostrano le ultime 10 produzioni.
- **Formule**: crea (nome, descrizione, prezzo di vendita, righe), modifica righe e quantità, elimina (con conferma, solo se nessuna produzione la usa). Il prezzo di vendita si modifica in Costi.
- Nessuna scrittura su WooCommerce: niente `withStockLock`. Errori imprevisti nelle azioni → `systemLog()` come nel resto dell'app.

## Pagina Margini (ex Costi)

- Legge le stesse tabelle; le schede dei prodotti mostrano le righe in sola lettura, con le righe di categoria come "Fragranza (media di N)" al costo medio.
- Tolta la sezione modificabile delle voci di costo e la modifica delle ricette; al loro posto un collegamento "Modifica materie prime e formule in Produzione". Restano prezzo di vendita, nome/descrizione, tasse e margini, eliminazione del prodotto.
- `npm run costs:import` continua a funzionare (assegna anche la categoria con la stessa tabella di corrispondenza dei codici).

## Lista della spesa stampabile

- Il piano (righe formula, fragranza, pezzi) vive nei parametri dell'indirizzo, così si può ricaricare e condividere fra Andrea e Gilda senza tabelle in più.
- `/produzione/lista` mostra intestazione con data, piano riassunto, poi per fornitore: voce, manca, confezioni × formato, costo, link (visibile per intero in stampa); totale. Pulsante "Stampa / salva PDF" (`window.print()`), nascosto in stampa.

## Limiti Cloudflare

Nessuna nuova dipendenza; i calcoli lavorano su poche decine di righe (ben sotto i 10 ms di CPU). `npm run cf:size` riportato nel commit.

## Verifiche

- Test unitari: pezzi realizzabili e voce limitante, giacenze negative, unità incoerenti, lista della spesa (arrotondamento alle confezioni, raggruppamento per fornitore, voci già sufficienti), media di categoria.
- Test repository su D1 locale (come `costs-repo.test.ts`): arrivo, correzione, produzione con movimenti, annullamento che riporta le giacenze, eliminazioni bloccate.
- Test della migrazione: righe "fragranza" convertite in righe di categoria, altre righe invariate, categorie assegnate dai codici.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run cf:size`.
- Screenshot a 390 e 1440 px in locale con un utente temporaneo (mai toccare gli utenti locali esistenti); pagina stampabile controllata in anteprima di stampa.

## Fuori dallo scopo

- Aumento della giacenza WooCommerce alla produzione.
- Scorte minime e ordini salvati con stato.
- Esportazione Excel della lista.
