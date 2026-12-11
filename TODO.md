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

## Step 43 – Produzione rifatta, archivio Fragranze e Margini a mano 🆕

Sostituisce il design dei "formati d'acquisto" annotato il 2026-12-10, che non si fa più. Design completo: [docs/superpowers/specs/2026-12-11-produzione-fragranze-margini-design.md](docs/superpowers/specs/2026-12-11-produzione-fragranze-margini-design.md).

**Regole di lavoro di questo step**: si lavora su un **ramo separato** e si prova in locale con il D1 locale. Il 2026-12-11 Andrea ha dato l'ok ad andare online appena le verifiche passano ("vai pure live"), senza aspettare la sua prova.

**In breve (concordato con Andrea il 2026-12-11)**

- **Margini a mano**: un costo per voce valido per tutti i prodotti, scritto solo in Margini; le quantità vengono dalle formule di Produzione. Valori di oggi mantenuti, fragranza unica a 12,68 cent/g.
- **Fragranze** (pagina nuova sotto Statistiche): nome in cassa, nome originale, fornitore, link, uso (candele / spray / entrambi), giacenza in grammi. Le 45 fragranze caricate dall'Excel diventano l'archivio.
- **Produzione rifatta**: calcolatore (prodotto, fragranza dall'archivio filtrata per uso, pezzi → quanto serve) con "Aggiungi al piano"; piano salvato e condiviso con riepilogo (fragranze: serve, hai, manca; altre voci: totale); consigli "cosa puoi fare con quello che hai" e "fondi da finire"; formule in fondo.
- Spariscono dall'interfaccia "Cosa posso produrre", "Ho prodotto…", storico movimenti e giacenze di cera, alcool e packaging (le tabelle restano su D1).

### Da fare

- [x] Design concordato con Andrea e spec scritta
- [x] Spec rivista da Andrea
- [x] Piano di implementazione
- [x] Ramo separato: migrazione 0026, logica, repository, pagine Produzione, Fragranze e Margini, menu, test
- [x] Prova in locale (anteprima a 390 e 1440 px): Fragranze, calcolatore, piano, consigli, stampa, Margini; worker 1,87 MiB
- [ ] Controllo dei nomi doppi online, merge su `main`, migrazione online, push

**Fatto quando**: Margini calcola dai costi scritti a mano e dalle formule; l'archivio Fragranze ha giacenza e uso; in Produzione il calcolatore aggiunge al piano salvato e il riepilogo dice quanta fragranza manca e quanto serve del resto; i consigli mostrano cosa fare con le fragranze in casa e i fondi da finire.

---

## Idee da valutare

Proposte non ancora decise; diventano step solo dopo il via.

- Nessuna per ora.
