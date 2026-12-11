# Magazzino, Produzione candele e spray, Lista della spesa (Step 44)

Data: 2026-12-11 · Concordato con Andrea in chat lo stesso giorno.

Sostituisce lo Step 43 (archivio Fragranze, Produzione con piano, Margini a mano), che Andrea ha provato online e non lo convince.

## Obiettivo

Un **magazzino unico** delle materie prime è la fonte delle due pagine di produzione: candele e spray. Andrea:

- decide cosa produrre con un calcolatore;
- mette le righe in una **produzione unica**;
- vede cosa comprare;
- segna ogni riga come **prodotta**, e il magazzino scala da solo.

Niente prezzi: i margini spariscono.

**Fatto quando** sono vere tutte queste cose:

- il magazzino mostra tutte le materie, con giacenza in sola lettura, "Arrivati" e "Correggi";
- le due pagine di produzione calcolano il fabbisogno dalla formula e dicono cosa si può realizzare e cosa lo limita;
- la Lista della spesa mostra la produzione divisa in Candele e Spray, con serve, hai e manca;
- "Prodotta" scala il magazzino, oppure si blocca se manca qualcosa.

## Decisioni di Andrea (2026-12-11)

| Tema                                | Decisione                                                                                                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Margini                             | Pagina tolta.                                                                                                                                                                                 |
| Menu                                | "Statistiche" diventa **"Magazzino e dati"**, con sotto: Statistiche, Magazzino, Produzione candele, Produzione spray, Lista della spesa.                                                     |
| Prezzi                              | Nessun prezzo nel magazzino né altrove nella produzione.                                                                                                                                      |
| Correzione giacenza                 | Giacenza in sola lettura. "Arrivati" + Carica aggiunge; un tasto **Correggi** separato scrive la giacenza vera (scelta B).                                                                    |
| Produzione                          | **Una sola**, con le righe raggruppate in Candele e Spray.                                                                                                                                    |
| Formula                             | Andrea sceglie e modifica a mano le righe; si parte dalle formule di oggi, che sono giuste. La fragranza è un posto nella formula (grammi per pezzo); quella vera si sceglie nel calcolatore. |
| Prodotta                            | Riga per riga (scelta A).                                                                                                                                                                     |
| Lista della spesa                   | Tutte le materie con serve · hai · manca, il manca in evidenza (scelta B).                                                                                                                    |
| Materia insufficiente su "Prodotta" | **Blocca**: non scala nulla e dice cosa manca (scelta A).                                                                                                                                     |
| Palo santo                          | Esce dalla produzione e anche dal magazzino: gli stick non si copiano (Andrea, rilettura della spec).                                                                                         |
| Cosa puoi realizzare                | Conta **tutte** le materie della formula e dice quale limita (scelta A).                                                                                                                      |
| Dati                                | Tabelle nuove (approccio A). Le tabelle vecchie restano su D1, non usate.                                                                                                                     |
| Storico movimenti                   | Registrato su D1, non mostrato a schermo.                                                                                                                                                     |
| Messa online                        | Supposto: direttamente dopo le verifiche, come lo Step 43 ("vai"). Andrea può chiedere di provarla prima in locale.                                                                           |

## Menu e indirizzi

**Sezione "Magazzino e dati"**: la voce principale punta a `/statistiche`. Le sottovoci sono:

| Pagina                     | Indirizzo             |
| -------------------------- | --------------------- |
| Statistiche                | `/statistiche`        |
| Magazzino                  | `/magazzino`          |
| Produzione candele         | `/produzione/candele` |
| Produzione spray           | `/produzione/spray`   |
| Lista della spesa          | `/lista-spesa`        |
| Versione da stampare o PDF | `/lista-spesa/stampa` |

**Rimandi permanenti** in `next.config`:

| Da                  | A                                      |
| ------------------- | -------------------------------------- |
| `/margini`          | `/statistiche`                         |
| `/costi`            | `/statistiche` (oggi va su `/margini`) |
| `/fragranze`        | `/magazzino`                           |
| `/produzione`       | `/produzione/candele`                  |
| `/produzione/lista` | `/lista-spesa/stampa`                  |

## Dati (migrazione 0027)

### Tabelle nuove

**`stock_items`** (magazzino)

| Colonna         | Tipo e vincoli                                          |
| --------------- | ------------------------------------------------------- |
| `id`            | INTEGER PK                                              |
| `name`          | TEXT NOT NULL UNIQUE COLLATE NOCASE                     |
| `category`      | TEXT CHECK in (`ingredienti`, `accessori`, `fragranze`) |
| `unit`          | TEXT CHECK in (`g`, `ml`, `pz`)                         |
| `uses`          | TEXT CHECK in (`candele`, `spray`, `entrambi`)          |
| `stock_qty`     | REAL NOT NULL DEFAULT 0, CHECK ≥ 0                      |
| `original_name` | TEXT                                                    |
| `supplier`      | TEXT                                                    |
| `url`           | TEXT                                                    |
| `note`          | TEXT                                                    |
| `updated_at`    | TEXT NOT NULL                                           |
| `updated_by`    | INTEGER                                                 |

Note sulle colonne:

- `stock_qty ≥ 0` è garantito anche da D1: "Prodotta" si blocca se una giacenza andrebbe sotto zero.
- Le unità sono solo g, ml e pz, per decisione di Andrea.

**`stock_movements`** (registro dei movimenti)

| Colonna       | Tipo e vincoli                                       |
| ------------- | ---------------------------------------------------- |
| `id`          | INTEGER PK                                           |
| `item_id`     | FK → `stock_items` ON DELETE CASCADE                 |
| `kind`        | TEXT CHECK in (`arrivo`, `correzione`, `produzione`) |
| `delta`       | REAL NOT NULL                                        |
| `stock_after` | REAL NOT NULL                                        |
| `note`        | TEXT                                                 |
| `created_at`  | TEXT NOT NULL                                        |
| `created_by`  | INTEGER                                              |

**`stock_formula_lines`** (formule: una per tipo, nessuna tabella delle testate)

| Colonna   | Tipo e vincoli                                                     |
| --------- | ------------------------------------------------------------------ |
| `id`      | INTEGER PK                                                         |
| `kind`    | TEXT CHECK in (`candela`, `spray`)                                 |
| `item_id` | FK → `stock_items` ON DELETE RESTRICT, NULL per il posto fragranza |
| `qty`     | REAL > 0                                                           |

Vincoli: UNIQUE(`kind`, `item_id`) e un solo posto fragranza per `kind`, cioè un indice UNIQUE parziale su `kind` WHERE `item_id IS NULL`.

**`stock_plan`** (la produzione unica)

| Colonna                                                | Tipo e vincoli                       |
| ------------------------------------------------------ | ------------------------------------ |
| `id`                                                   | INTEGER PK                           |
| `kind`                                                 | TEXT CHECK in (`candela`, `spray`)   |
| `fragrance_id`                                         | FK → `stock_items` ON DELETE CASCADE |
| `qty`                                                  | INTEGER 1–9999                       |
| `created_at`, `created_by`, `updated_at`, `updated_by` |                                      |

Vincolo: UNIQUE(`kind`, `fragrance_id`).

Senza fragranza una riga non ha senso, quindi se la fragranza viene eliminata la riga se ne va. L'eliminazione è comunque bloccata finché la fragranza è nella produzione (vedi "Elimina").

### Copia dei dati

1. Da `fragrances` (34 online): name, original_name, supplier, url, uses, stock_g → `stock_qty`, note. Categoria `fragranze`, unità `g`.
2. Da `cost_items` con `category <> 'fragranza'`, tranne gli stick di palo santo (`code = 'palo_santo_stick'`): online sono 8 voci. Il nome resta, la giacenza riparte da 0 e il prezzo non viene copiato.

   **Categoria per codice**:

   | Categoria   | Voci                                                                  |
   | ----------- | --------------------------------------------------------------------- |
   | Ingredienti | `cera_soia_sp50`, `alcool_96`, `acqua_demineralizzata`                |
   | Accessori   | tutte le altre, comprese quelle senza codice (es. "Adesivi stoppini") |

   **Uso dalle formule**: candele se la voce è solo nella formula `candela`, spray se è solo in `spray`, entrambi negli altri casi (compreso chi non è in nessuna formula, come gli adesivi).

   **Unità**: restano quelle di oggi (online l'alcool è in ml); un'eventuale voce in `stick` diventa `pz`.

   **Note**: non si copiano. Sono appunti sui prezzi di acquisto, e lo Step 44 non ha prezzi. Delle note delle fragranze si tolgono "Prezzo: …" e "Prezzo da inserire".

   **Nomi uguali** a una fragranza non dovrebbero esserci. La migrazione fallisce se ci sono: prima della migrazione online si controlla in sola lettura.

3. **Formule**:
   - le righe di `cost_recipe_lines` dei prodotti con `kind = 'candela'` / `'spray'` diventano righe di `stock_formula_lines`;
   - la riga sulla voce Fragranza (`code = 'fragranza'`) diventa il posto fragranza (`item_id NULL`);
   - le altre righe puntano all'elemento copiato, abbinato per nome;
   - il palo santo (`kind = 'altro'`) non si copia.
4. **Produzione**: le righe di `production_plan` con prodotto candela o spray e fragranza non nulla. La fragranza viene abbinata per nome.
5. **Tabelle vecchie** non toccate: `cost_items`, `cost_products`, `cost_recipe_lines`, `cost_settings`, `fragrances`, `production_plan`, `productions`, `material_movements`.

## Pagine

### Magazzino (`/magazzino`)

- **Struttura**: ricerca (nome o nome originale), filtro Tutti / Candele / Spray, poi tre gruppi nell'ordine Ingredienti, Accessori, Fragranze, ciascuno in ordine alfabetico.
- **Ogni riga** mostra:
  - nome, uso; per le fragranze anche nome originale, fornitore e link ("pagina del prodotto");
  - la nota, se c'è;
  - la **giacenza** in sola lettura, per esempio "240 g", in grigio se è 0;
  - il campo **Arrivati** (decimale con la virgola, > 0) con il tasto **Carica**;
  - **Correggi**, che apre un campo con la giacenza attuale: si scrive quella vera (≥ 0) e si conferma con "Salva giacenza";
  - **Modifica**.
- **Arrivati**: aggiunge la quantità e registra un `arrivo`.
- **Correggi**: registra una `correzione` con la differenza.
- **Modifica e Nuovo elemento**: nome, categoria, unità, uso, note; per le fragranze anche nome originale, fornitore e link (https).
  - Cambiare categoria fra fragranze e non fragranze è vietato, così le formule e la produzione restano coerenti.
  - Cambiare l'unità non converte la giacenza: il modulo lo dice.
- **Elimina** (in Modifica, con conferma) si può solo se l'elemento non è in una formula né nella produzione. Altrimenti dice dove è usato.
- **Nomi doppi**, senza distinguere maiuscole: rifiutati con un messaggio.

### Produzione candele / Produzione spray (`/produzione/candele`, `/produzione/spray`)

Stesso componente, parametrizzato dal tipo.

1. **Calcolatore**.
   - **Fragranza**: un menu con le fragranze in uso per quel tipo (`uses` = tipo oppure `entrambi`), ciascuna con la giacenza.
   - **Pezzi**: intero da 1 a 9999.
   - **Risultato**: per il posto fragranza e per ogni materia della formula mostra serve (per eccesso, all'unità intera), hai e manca. Il manca è in rosso; se basta, ✓.
   - **"Aggiungi alla produzione"**: somma i pezzi se la riga (tipo, fragranza) esiste già, fino a 9999.
   - **Formula vuota o senza posto fragranza**: il calcolatore dice "Completa la formula qui sotto" e non permette di aggiungere.
2. **Cosa puoi realizzare**. Per ogni fragranza del tipo con giacenza > 0:
   - **Pezzi possibili**: il minimo, su tutte le righe della formula, di floor(giacenza / quantità per pezzo).
   - **Cosa limita**: la materia (o la fragranza) con quel minimo; in caso di pari vince la fragranza.
   - **Elenco principale**: le fragranze con almeno 1 pezzo, in ordine di pezzi decrescente, poi per nome. Esempio: "Pop Corn · 4 candele · limita: Bicchiere 30 cl".
   - **"Fondi da finire"**: le fragranze che non bastano per un pezzo, con i grammi. Se a non bastare è un'altra materia, la fragranza non è un fondo: resta nell'elenco principale con 0 pezzi e "limita: …".
3. **Formula**, in un riquadro chiuso in fondo.
   - **Righe**: "Fragranza (scelta nel calcolatore) · 16,4 g", poi le materie con la loro quantità.
   - **Modifica**: quantità; togli riga; aggiungi una riga da un menu con i soli elementi del magazzino in uso per quel tipo, non fragranze, non già presenti. Il posto fragranza si può modificare ma non togliere.
   - **Validazione**: quantità > 0 con al massimo 3 decimali; almeno il posto fragranza.

### Lista della spesa (`/lista-spesa`)

1. **In programma**, in due gruppi: Candele e Spray.
   - **Ogni riga**: fragranza, pezzi (campo che si salva uscendo o con Invio), **Togli**, **Prodotta**.
   - **Prodotta**: in un'unica azione sul server, ricalcola il fabbisogno della riga dalla formula attuale e controlla le giacenze.
     - Se una o più materie non bastano, non scala nulla e risponde con l'elenco: "Bicchiere 30 cl: servono 12, ne hai 8".
     - Altrimenti, in un solo batch D1:
       - scala ogni materia;
       - registra un movimento `produzione` per materia, con la nota "12 candele Ambra";
       - elimina la riga.
     - **Due "Prodotta" sulla stessa riga quasi insieme**: lo scarico è condizionato all'esistenza della riga (DELETE … RETURNING o controllo nello stesso batch), così il magazzino scala una volta sola e il secondo riceve "Riga già prodotta".
   - **Svuota produzione**, con conferma: non tocca il magazzino.
   - **Produzione vuota**: rimanda alle due pagine di produzione.
2. **Da comprare**: tutte le materie della produzione, sommate fra le righe e fra candele e spray.
   - **Gruppi**: Fragranze, Ingredienti, Accessori.
   - **Ogni materia**: serve · hai · manca (in rosso) oppure "basta".
   - **Fragranze**: con fornitore e link.
3. **Scarica PDF**: rimanda a `/lista-spesa/stampa`, la stessa pagina impaginata per la stampa con i link scritti per intero.

## Logica (funzioni pure, testate)

`src/lib/stock-production.ts` (nome indicativo):

| Funzione                                  | Cosa fa                                                                                 |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `needsFor(kind, fragranceId, qty, data)`  | Fabbisogno di una riga: elenco di `{ item, need, stock, missing }`, fragranza compresa. |
| `canMake(kind, data)`                     | Pezzi possibili per fragranza e materia che limita; separa i fondi da finire.           |
| `shoppingList(plan, data)`                | Fabbisogno sommato per materia con serve, hai e manca, raggruppato per categoria.       |
| `shortages(kind, fragranceId, qty, data)` | Le materie insufficienti, usate da "Prodotta".                                          |
| Parser                                    | Quantità, giacenza, pezzi.                                                              |

Arrotondamenti:

- il fabbisogno si arrotonda per eccesso all'unità intera sul totale di ogni materia, ignorando i resti della virgola mobile;
- i pezzi possibili per difetto.

## Codice tolto

- **Pagine**: `src/app/(cassa)/margini`, `src/app/(cassa)/fragranze`, `src/app/(cassa)/produzione` (sostituita).
- **Logica**:
  - `src/lib/fragrances*.ts`, `production-plan*.ts`, `production-repo.ts`, `product-kinds.ts`;
  - `costs*.ts` e `material-categories.ts`: verificato il 2026-12-11, li usano solo le pagine che si tolgono;
  - le funzioni sulle quantità (`parseQty`, `qtyToInput`, `formatQty`) passano nel modulo nuovo.
- **Script**: `scripts/import-costs.mjs`.
- **Test e migrazioni**:
  - i test delle migrazioni vecchie restano;
  - le migrazioni vecchie non si toccano;
  - una migrazione vecchia che non si può più testare senza il codice tolto si testa solo a livello SQL.

## Prove

- **Test della migrazione 0027**, su dati con la forma di quelli online:
  - fragranze con note e usi diversi;
  - voci senza codice;
  - alcool in ml;
  - stick di palo santo, che non vengono copiati;
  - formula candela con la voce Fragranza;
  - piano con righe del palo santo e con fragranza nulla.
- **Test della logica**: esempi calcolati a mano nei commenti, compresa la materia che limita e la parità con la fragranza.
- **Test del repository**:
  - arrivo, correzione, nomi doppi;
  - eliminazione bloccata;
  - "Aggiungi" che somma;
  - "Prodotta" che scala e registra;
  - "Prodotta" bloccata, senza alcuna modifica;
  - doppio "Prodotta".
- **Controlli completi**: lint, tipi, test, format:check, build, `cf:size`.
- **Anteprima locale** (porta 8799, utente temporaneo `verifica` poi eliminato), a 390 e 1440 px:
  - magazzino: carica, correggi, nuovo, doppione;
  - calcolatore e "Aggiungi";
  - "Cosa puoi realizzare";
  - Lista della spesa: Prodotta riuscita e Prodotta bloccata;
  - stampa;
  - i rimandi degli indirizzi vecchi.

## Messa online

Su un ramo separato, un commit per passo. Dopo le verifiche, in quest'ordine:

1. controlli in sola lettura sul D1 online:
   - nomi uguali fra fragranze e voci;
   - voci senza codice;
   - formule di candela e spray presenti;
2. merge su `main`;
3. `npm run db:migrate:remote`;
4. push (deploy automatico);
5. lo step passa in STORICO.md.

## Fuori da questo step

- Più formule per tipo (per esempio candela piccola e grande).
- Storico dei movimenti a schermo.
- Prezzi e margini: i dati restano su D1 per un eventuale ritorno.
