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
- **Menu guidato**: ordine Cassa → Eventi → Carico → Statistiche; le voci figlie stanno in una riga sotto l'intestazione dentro la loro sezione (Cassa → Vendite evento, Statistiche → Costi). Senza evento attivo Carico e Vendite evento non compaiono (le pagine rimandano a Eventi) e in alto si legge "Vendita diretta": la Cassa serve alle vendite dirette.
- **Registro di sistema** (`/registro`, dal menu dell'operatore): ogni nuovo evento dietro le quinte o errore va scritto con `systemLog()` (`src/lib/system-log.ts`), mai in modo ripetitivo (solo al primo errore di una serie e al ritorno alla normalità). Tenuto 60 giorni.
- **Niente spostamenti di layout ai clic**: ciò che compare dopo un'azione (errori, resto, sconti, pulsanti secondari) ha il suo spazio già riservato o sta sovrapposto nella stessa cella; testi dei pulsanti che cambiano non ne cambiano la larghezza.
- **Carico bloccato dalla prima vendita valida**: si modifica solo dopo "Sblocca carico" con conferma (controllo anche sul server); dopo il salvataggio torna bloccato.
- **Prodotti solo per l'evento** (tabella `event_products`, `src/lib/event-products.ts`): non esistono su WooCommerce e non ci vengono mai scritti; in cassa hanno **id negativo** e i pezzi al banco stanno in `event_stock` con quell'id. Ogni codice che legge prodotti da WooCommerce per id salta gli id negativi.
- **Niente dati economici veri nel repository** (è pubblico): incassi, archivio e costi di produzione stanno solo su D1 (`costi-produzione.json` resta in locale, in `.gitignore`); nei test e nei segnaposto si usano valori di esempio.
- **Vendite dirette** (`src/lib/direct-sales.ts`): solo a mercatino spento, in `sales` con `channel = 'diretta'` ed evento fisso `diretta` (mai un evento vero né un mercatino); i prodotti personalizzati hanno **id negativo** e nessuna giacenza. Si vedono ed eliminano (annullamento) solo dalla tendina delle Statistiche; non si modificano. Con **pagamento in futuro** (`pay_later = 1`, `paid_at` vuoto) restano in attesa, con avviso nelle Statistiche, finché "Pagamento ottenuto" non scrive data, operatore e metodo; la giacenza scende già alla vendita e il lordo le conta subito.
- **Nessun ordine di prova sul negozio** (compaiono nell'app WooCommerce con notifica): la logica degli ordini online si prova con notifiche firmate simulate.

---

## Step 37 – Spazi fra gli elementi più ariosi e coerenti

Richiesta: "a volte sembra tutto molto attaccato". Prima di toccare le pagine, che cosa c'è oggi (conteggio delle classi nel codice e screenshot a 390 e 1440 px):

- **Ritmo fra le sezioni di pagina diverso da pagina a pagina**: Costi e Statistiche `gap-8`, Vendite evento e Carico `gap-6`, Registro `gap-5`. Passando da una pagina all'altra cambia la "densità" senza motivo
- **Titolo di sezione troppo vicino al contenuto**: quasi ovunque `gap-2` (8 px) fra un titolo ("Vendite", "Prodotti venduti", "Voci") e il suo riquadro: titolo e blocco si leggono incollati
- **Righe degli elenchi basse**: `py-1.5`/`py-2` nelle tendine delle Statistiche (vendite dirette, ordini online) e in alcune liste; sul telefono le righe sono vicine e i tocchi meno comodi (minimo consigliato ~44 px di area toccabile)
- **Riquadri con margini interni diversi**: `p-3`, `px-3 py-2`, `px-4 py-3`, `p-5` per riquadri dello stesso tipo (avvisi, schede, totali)
- **Spazi piccolissimi molto usati**: `gap-0.5`, `gap-1`, `gap-1.5` (~90 volte): giusti dentro un blocco di testo (titolo + sottotitolo), troppo stretti fra elementi diversi (es. pulsanti, campi di un modulo)

Proposta (da confermare guardando gli screenshot prima/dopo):

- [ ] ⚠️ **Scala di spazi fissa**, poche misure con un ruolo ciascuna:
  - fra sezioni della pagina: 32 px (`gap-8`), 24 px sul telefono
  - fra titolo di sezione e contenuto: 12 px (`gap-3`)
  - dentro i riquadri: 16 px (`p-4`), 20 px dal Mac in su per le schede grandi
  - fra elementi diversi dentro un riquadro (righe, campi, pulsanti): 12 px; fra righe di un elenco: almeno `py-2.5` e 44 px toccabili sul telefono
  - testo che va insieme (titolo + sottotitolo, etichetta + valore): 2–4 px, come oggi
- [ ] Componenti comuni `PageHeader` e `Section` (titolo, descrizione, contenuto) che applicano la scala, così le pagine nuove la seguono da sole
- [ ] Passata pagina per pagina: Eventi, Carico, Vendite evento, Statistiche (con le tendine), Costi, Registro, Account, accesso
- [ ] **La Cassa (griglia e carrello) resta com'è**: per gli spazi va bene così
- [ ] Rispettare la regola "niente spostamenti di layout ai clic"
- [ ] Verificato con screenshot prima/dopo a 390 e 1440 px di ogni pagina
- [ ] Commit e push

**Fatto quando**: tutte le pagine tranne la Cassa usano la stessa scala e negli screenshot nessun titolo o riquadro è "attaccato"; la Cassa non cambia.

---

## Step 38 – Niente modalità lettura di Safari

Safari sul Mac offre la "Modalità lettura" (⌘⇧R, icona nella barra degli indirizzi) sulle pagine che gli sembrano articoli: nella cassa non serve e mostra le pagine senza grafica né pulsanti.

- [ ] ⚠️ Safari non ha un'opzione ufficiale per spegnerla: decide da solo guardando la pagina (testo in paragrafi, `<article>`, titoli). Si prova a non sembrare un articolo: niente `<article>`/struttura da articolo nelle pagine, testi descrittivi non in paragrafi lunghi, contenuto principale come applicazione (`role="application"` o simili solo se non peggiora l'accessibilità). Verificare pagina per pagina quali la attivano oggi
- [ ] Nell'app installata dal Dock (finestra senza barra degli indirizzi) la modalità lettura non è a portata: controllare se ⌘⇧R funziona anche lì
- [ ] Verificato su Safari per Mac: l'icona della modalità lettura non compare in nessuna pagina e ⌘⇧R non fa nulla
- [ ] Commit e push

**Fatto quando**: su Safari per Mac nessuna pagina della cassa si apre in modalità lettura.

---

## Step 39 – Prenotazioni (solo a mercatino spento)

Un cliente vuole dei pezzi che sono in magazzino ma li ritira più avanti: i pezzi si mettono da parte e non si vendono più né sul sito né in cassa.

Decisioni prese:

- Solo **a mercatino spento**, come le vendite dirette: con un evento attivo non si creano, non si modificano e non si ritirano (si possono solo vedere e annullare)
- Solo **prodotti in magazzino** con giacenza WooCommerce: niente prodotti personalizzati né pezzi da produrre
- **La prenotazione scala subito la giacenza WooCommerce** (il sito non li vende più); nessun ordine su WooCommerce, tutto su D1
- Niente acconti; niente ritiro a un mercatino
- **Il Carico non considera le prenotazioni**: si basa sempre sulla giacenza effettiva, che le prenotazioni hanno già scalato
- Nelle Statistiche la prenotazione conta solo quando è ritirata (diventa una vendita diretta)

Da fare:

- [ ] D1: tabelle `reservations` (cliente, nota, data prevista di ritiro facoltativa, stato `aperta`/`ritirata`/`annullata`, operatore, vendita collegata) e `reservation_lines`; piano di giacenza salvato come per le vendite (nuovo tentativo senza doppi scalamenti)
- [ ] **Creazione dalla Cassa**: nel carrello della vendita diretta, accanto a "Conferma vendita", il pulsante **"Prenota"**; nome del cliente obbligatorio, data di ritiro e nota facoltative; tutto dentro `withStockLock`
- [ ] **Modifica**: dall'elenco, "Modifica" riapre la prenotazione nel carrello (prodotti e quantità); al salvataggio si scala o si rimette in giacenza solo la differenza (pezzi aggiunti o tolti). Se nel frattempo la giacenza non basta, la modifica si ferma con un messaggio chiaro
- [ ] **Ritiro**: "Ritirata" la trasforma in una vendita diretta (stesso flusso del pagamento: contanti, SumUp, PayPal o "pagherà più avanti") senza scalare di nuovo la giacenza
- [ ] **Annullamento**: i pezzi tornano nella giacenza WooCommerce (anche con un evento attivo)
- [ ] **Dove si vede**: voce figlia **Cassa → Prenotazioni** con le prenotazioni aperte (cliente, prodotti, data di ritiro); pallino rosso sul menu quando una data di ritiro è passata; in cassa, sulle schede dei prodotti, "N prenotati"
- [ ] Test: creazione, modifica in più e in meno, ritiro senza doppio scalamento, annullamento, rifiuto con evento attivo, nuovo tentativo dopo un errore di WooCommerce
- [ ] Verificato con screenshot a 390 e 1440 px (prove in locale sul prodotto di test con `WOO_WRITE_ALLOWLIST`)
- [ ] Commit e push

**Fatto quando**: una prenotazione toglie i pezzi dal sito e dalla cassa, si modifica, si ritira come vendita diretta o si annulla rimettendo i pezzi, e il Carico non ne tiene conto.

---

## Idee da valutare

Proposte non ancora decise; diventano step solo dopo il via.

- Nessuna per ora.
