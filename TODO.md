# TODO – Cerapersa – Cassa eventi

Cose da fare dopo la versione 1.0. Quello che è già stato fatto, con le scelte e le verifiche di ogni step, è in [STORICO.md](STORICO.md).

**Legenda**

- `[ ]` da fare · `[x]` fatto · `[~]` in corso
- 🆕 = punto aggiunto perché necessario, non richiesto esplicitamente
- ⚠️ = decisione da prendere prima di scrivere codice
- **Fatto quando** = criterio di accettazione dello step

---

## Regole di lavoro

- Si segue **questa lista, nell'ordine**. Ogni step si chiude con un **commit dedicato** (`Step N: …`) e push; nessun commit mescola due step. Le voci si spuntano nello stesso commit.
- A step concluso si sposta lo step in [STORICO.md](STORICO.md), così qui restano solo le cose da fare.
- Prima di ogni commit passano `npm run lint`, `npm run typecheck`, `npm test` e `npm run build`.
- **Limiti del piano gratuito Cloudflare**: `npm run cf:size` a ogni step e dopo ogni nuova dipendenza (limite 3 MiB compressi; a v1.0 ~0,95 MiB), valore riportato nel messaggio di commit; 10 ms di CPU per richiesta; 100.000 richieste al giorno (attenzione ai controlli periodici).
- Le chiavi WooCommerce, Brevo e il segreto del webhook restano solo lato server.
- Importi sempre in centesimi interi.
- Messaggi dell'interfaccia in italiano.

## Decisioni in vigore

- **Sempre online**: niente modalità offline, service worker o coda di sincronizzazione. Senza rete la vendita si blocca con un messaggio chiaro.
- **Niente ordini WooCommerce per le vendite della cassa**: le vendite stanno su **Cloudflare D1**; su WooCommerce si scrive solo la giacenza totale (`stock_quantity`) dei prodotti gestiti.
- **Eventi e pezzi al banco su D1** (tabelle `events`, `event_stock`); un solo evento attivo alla volta.
- Prezzi **IVA inclusa**, calcolo tasse WooCommerce disattivo; **nessun documento fiscale**.
- Hosting: **Cloudflare Workers** (piano gratuito) con OpenNext, deploy automatico da `main`.
- **L'app è in produzione dalla v1.0**: scrive le giacenze vere. Le prove si fanno in locale con `WOO_WRITE_ALLOWLIST` sul prodotto di test; online solo prove in sola lettura o concordate.
- **Accesso con account personali** (Andrea, Gilda) su D1: ogni scrittura nelle azioni registra l'operatore (`currentUser()`); il proxy controlla solo la firma del cookie, pagine, API e azioni verificano l'utente su D1.
- **Un'operazione sulle giacenze alla volta**: ogni nuova operazione che legge e scrive giacenza WooCommerce o pezzi al banco va dentro `withStockLock` (`src/lib/stock-lock.ts`); nel browser `retryWhileBusy` mostra l'avviso e riprova.
- **Menu guidato**: ordine Cassa → Eventi → Carico → Statistiche; le voci figlie stanno in una riga sotto l'intestazione dentro la loro sezione (Cassa → Vendite evento e Prenotazioni, Statistiche → Margini e Produzione); il pallino di una voce figlia compare anche sulla sezione. Senza evento attivo Carico e Vendite evento non compaiono (le pagine rimandano a Eventi) e in alto si legge "Vendita diretta": la Cassa serve alle vendite dirette.
- **Registro di sistema** (`/registro`, dal menu dell'operatore): ogni nuovo evento dietro le quinte o errore va scritto con `systemLog()` (`src/lib/system-log.ts`), mai in modo ripetitivo (solo al primo errore di una serie e al ritorno alla normalità). Tenuto 60 giorni.
- **Spazi delle pagine** (tranne la Cassa): le pagine nuove usano `Page`, `PageHeader` e `Section` (`src/components/layout/page.tsx`) e la scala scritta lì; niente spazi scelti a occhio.
- **Niente spostamenti di layout ai clic**: ciò che compare dopo un'azione (errori, resto, sconti, pulsanti secondari) ha il suo spazio già riservato o sta sovrapposto nella stessa cella; testi dei pulsanti che cambiano non ne cambiano la larghezza.
- **Carico bloccato dalla prima vendita valida**: si modifica solo dopo "Sblocca carico" con conferma (controllo anche sul server); dopo il salvataggio torna bloccato.
- **Prodotti solo per l'evento** (tabella `event_products`, `src/lib/event-products.ts`): non esistono su WooCommerce e non ci vengono mai scritti; in cassa hanno **id negativo** e i pezzi al banco stanno in `event_stock` con quell'id. Ogni codice che legge prodotti da WooCommerce per id salta gli id negativi.
- **Produzione**: le materie prime di Produzione sono la fonte dei costi di Margini (fragranza = media della categoria); le quantità dalle formule si arrotondano per eccesso, i pezzi realizzabili per difetto; registrare una produzione scala solo le materie prime, mai le giacenze di WooCommerce; ogni giacenza resta correggibile a mano.
- **Niente dati economici veri nel repository** (è pubblico): incassi, archivio e costi di produzione stanno solo su D1 (`costi-produzione.json` resta in locale, in `.gitignore`); nei test e nei segnaposto si usano valori di esempio.
- **Vendite dirette** (`src/lib/direct-sales.ts`): solo a mercatino spento, in `sales` con `channel = 'diretta'` ed evento fisso `diretta` (mai un evento vero né un mercatino); i prodotti personalizzati hanno **id negativo** e nessuna giacenza. Si vedono ed eliminano (annullamento) solo dalla tendina delle Statistiche; non si modificano. Con **pagamento in futuro** (`pay_later = 1`, `paid_at` vuoto) restano in attesa, con avviso nelle Statistiche, finché "Pagamento ottenuto" non scrive data, operatore e metodo; la giacenza scende già alla vendita e il lordo le conta subito.
- **Prenotazioni** (`src/lib/reservations*.ts`, tabella `reservations`): solo a mercatino spento e solo prodotti del magazzino; la giacenza WooCommerce scende alla prenotazione (piano salvato prima di scrivere, come le vendite) e il Carico non ne tiene conto. Modifica = solo la differenza; ritiro = vendita diretta con `reservationId` che non riscrive la giacenza; annullamento (anche a mercatino attivo) = i pezzi tornano. Nelle Statistiche contano solo da ritirate.
- **Nessun ordine di prova sul negozio** (compaiono nell'app WooCommerce con notifica): la logica degli ordini online si prova con notifiche firmate simulate.

---

## Step 38 – Niente modalità lettura di Safari 🔄

Safari sul Mac offre la "Modalità lettura" (⌘⇧R, icona nella barra degli indirizzi) sulle pagine che gli sembrano articoli: nella cassa non serve e mostra le pagine senza grafica né pulsanti.

- [x] Safari non ha un modo ufficiale per spegnerla (nessun meta o attributo): decide il suo script interno (`ReaderArticleFinder`) guardando la pagina
- [x] Verifica con lo script vero di Safari (estratto dal Mac ed eseguito nel browser di prova): su accesso, Cassa, Eventi, Statistiche, Vendite evento, Costi, Registro e Account, a 390 e 1440 px, **nessuna pagina risulta leggibile**, anche con molte voci lunghe nel Registro; un finto articolo invece sì (il controllo funziona)
- [x] Prevenzione: tolti gli `<article>` dalle schede dei Costi (Safari li tratta come articoli)
- [x] Compare **su tutte le pagine dell'app installata nel Dock**: l'app (Web App di Safari) ha nel menu Vista "Mostra modalità Lettura" con ⌘⇧R, che in Chrome è "ricarica" (facile premerla per abitudine)
- [x] `ReaderShortcut` nel layout radice: ⌘⇧R viene fermata prima del menu e ricarica la pagina come in Chrome (test della scorciatoia)
- [x] Commit e push
- [ ] Verificato da Andrea nell'app dal Dock dopo il deploy: ⌘⇧R ricarica la pagina e non apre più la modalità Lettura (resta solo la voce di menu, che non si può togliere)

**Fatto quando**: su Safari per Mac nessuna pagina della cassa si apre in modalità lettura.

---

## Step 43 – Materie prime con formati d'acquisto e lista della spesa ottimizzata 🆕

Oggi ogni materia prima ha una sola confezione: non si possono segnare più formati (fragranza 50 g e 250 g, cera 5 kg e 10 kg, alcool a cartone, bottiglie spray di più tagli) e la lista della spesa non sa combinarli. Le fragranze inoltre si usano solo per candele, solo per spray o per entrambi, ma in Produzione compaiono tutte.

**Come lavora Andrea oggi** (il flusso da seguire): decide più o meno cosa produrre → guarda cosa ha già per non comprare troppo → mescola i formati delle fragranze per ottimizzare la giacenza → stila la lista di candele e spray → la aggiusta in base ai formati disponibili dai fornitori.

**Regole di lavoro di questo step** ⚠️: si lavora su un **ramo separato**, si prova sul server di sviluppo locale con il D1 locale; **niente push su `main`, deploy o migrazioni online** finché Andrea non l'ha visto e dato l'ok.

### Design concordato (2026-12-10, strada 1 di 3)

**Dati**

- **Materia prima** (`cost_items`): nome, categoria, unità, **una sola giacenza**, note. Prezzo, confezione, fornitore e link passano ai formati.
- Solo per le fragranze: **uso** = candele · spray · entrambi.
- **Formato d'acquisto** (tabella nuova, uno o più per materia prima): quantità nell'unità della materia prima (alcool convertito in grammi come oggi), prezzo, **fornitore**, link, **disponibile sì/no**, nota breve. Il fornitore sta sul formato: la stessa fragranza può avere formati di fornitori diversi.
- **Costo per Margini**: **media** del costo per unità dei formati con prezzo (Andrea vuole un pressapoco, non il centesimo). Senza formati con prezzo vale 0 ed è segnalata, come oggi.
- **Migrazione**: ogni materia prima attuale diventa materia prima + un formato (confezione, prezzo, fornitore e link di oggi, disponibile). Giacenze, formule, produzioni e storico invariati.
- **Uso delle 45 fragranze** riempito dall'Excel "Giacenze, formule e disponibilità" (scheda Candele → candele, scheda Spray → spray, Fireplace → entrambi); Andrea corregge dove serve.
- Palo Santo resta in due voci, (candele) e (spray), perché sono oli diversi; si possono unire in una voce con due formati se Andrea lo decide.

**Schermate**

- **Giacenze**: riga con nome, giacenza (campo che si salva da solo) e riassunto formati ("50 g · 250 g"); aprendola, i formati con quantità, prezzo, fornitore, link e interruttore **disponibile / esaurito** (un tocco); aggiungi, modifica, elimina formato. Filtro fragranze **Tutte / Candele / Spray** e uso nella scheda della fragranza.
- **Da ordinare** e **Ho prodotto…**: per una formula di candela solo fragranze candele o entrambi; per lo spray solo spray o entrambi.
- **Lista della spesa** (anche stampabile): per fornitore del formato scelto; ogni riga dice cosa comprare e cosa avanza (_Gelsomino — servono 120 g, hai 15 g → 2 × 50 g, avanzano 0 g_; _Pop Corn → 1 × 250 g, avanzano 35 g = 2 candele_; _avanzano 8 g, non bastano per un pezzo_). Interruttore **esaurito** accanto al formato scelto: si gira lì mentre si controllano i siti e la lista si ricalcola. Se tutti i formati sono esauriti la riga resta in evidenza ("nessun formato disponibile").
- **Margini**: nessuna novità visibile, solo il costo dalla media dei formati.

**Scelta dei formati** (criterio di Andrea: A + B)

- Tra le combinazioni di formati **disponibili** che coprono quello che manca, vince quella che **avanza meno**; a parità di avanzo, quella che **costa meno**.
- L'avanzo deve essere **utilizzabile**: la lista dice per quanti pezzi interi basta (candela o spray secondo l'uso) e segnala il fondo che non basta per un pezzo.
- La disponibilità la segna Andrea a mano (i siti dei fornitori non si possono leggere in automatico).

**Scartato per ora**: l'app che ritocca il piano da sola per finire l'avanzo (strada 3, si valuta dopo); spese di spedizione, soglie di spedizione gratuita, tempi di consegna (Andrea: conta solo la disponibilità dei formati).

### Da fare

- [x] Design concordato con Andrea (dati e schermate)
- [ ] ⚠️ Da presentare e far approvare ad Andrea prima della spec: funzionamento dettagliato della scelta dei formati (limiti, casi limite, formati senza prezzo) e prove
- [ ] Spec scritta in `docs/superpowers/specs/` e rivista da Andrea
- [ ] Piano di implementazione
- [ ] Ramo separato: migrazione, logica, repository, schermate, test
- [ ] Prova di Andrea sul server locale
- [ ] Solo dopo l'ok di Andrea: merge su `main`, migrazione online, push

**Fatto quando**: ogni materia prima può avere più formati con disponibilità; in Produzione e Da ordinare si vedono solo le fragranze adatte al prodotto; da un piano la lista della spesa propone per ogni voce la combinazione di formati disponibili che avanza meno, con l'avanzo espresso in pezzi interi; Margini usa il costo medio dei formati.

---

## Idee da valutare

Proposte non ancora decise; diventano step solo dopo il via.

- Nessuna per ora.
