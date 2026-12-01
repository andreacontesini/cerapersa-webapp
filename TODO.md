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
- **Nessun ordine di prova sul negozio** (compaiono nell'app WooCommerce con notifica): la logica degli ordini online si prova con notifiche firmate simulate.

---

## Step 13 – Ordini online sempre ricevuti 🆕

Oggi la cassa scopre gli ordini online solo tramite i due webhook. WooCommerce **disattiva da solo** un webhook dopo alcune consegne fallite di fila (5 di default: errori o risposte lente), e da quel momento nessun ordine scala più i pezzi dal banco, senza nessun avviso. Il webhook resta la via veloce, ma non deve essere l'unica.

- [ ] **Recupero periodico degli ordini**: con un evento attivo il server legge da WooCommerce gli ordini modificati dopo l'ultimo controllo (`GET /orders?modified_after=…`) e li passa alla stessa logica del webhook (`handleOnlineOrder`, già idempotente grazie a `online_orders`): un ordine già arrivato col webhook viene ignorato, uno perso viene recuperato
  - [ ] Si considerano solo ordini creati **dopo l'attivazione dell'evento** (il webhook oggi non ne ha bisogno, il recupero sì: altrimenti ordini vecchi toglierebbero pezzi dal banco)
  - [ ] Punto di partenza salvato su D1 (ultimo controllo riuscito); al primo controllo si parte dall'attivazione dell'evento
  - [ ] Avviato dal controllo della cassa ogni 30 s già esistente, ma al massimo una volta ogni 1–2 minuti (orario salvato su D1) e in background (`ctx.waitUntil`): la cassa non aspetta WooCommerce
  - [ ] ⚠️ Valutare anche un **Cron Trigger** di Cloudflare (gratuito) per controllare anche a cassa chiusa; con OpenNext serve un punto d'ingresso personalizzato del Worker. Senza cron il recupero avviene comunque alla riapertura della cassa
- [ ] **Controllo e riattivazione dei webhook**: lo stesso controllo legge i webhook (`GET /webhooks`); se "Cassa – ordine creato" o "Cassa – ordine aggiornato" non sono attivi li rimette in `active`; se non ci riesce (permessi, webhook eliminato) la cassa mostra un avviso
  - [ ] ⚠️ Verificare in sola lettura che la chiave REST attuale possa leggere e modificare i webhook (serve un utente amministratore con permessi di lettura e scrittura)
- [ ] **Il webhook non deve fallire**: rivedere la route perché risponda 200 in tutti i casi che non sono un attacco (oggi dà 500 se manca il segreto); i 401 per firma sbagliata restano
- [ ] Indicatore discreto nella pagina Eventi: "Ordini online controllati alle hh:mm" e stato dei webhook
- [ ] Test: recupero con WooCommerce finto (ordine perso recuperato, ordine già gestito ignorato, ordine anteriore all'evento escluso, annullamento recuperato); prova online in sola lettura della chiamata agli ordini
- [ ] Commit e push

**Fatto quando**: un ordine pagato durante l'evento toglie i pezzi dal banco anche con i webhook disattivati (entro un paio di minuti a cassa aperta), e un webhook disattivato torna attivo da solo.

---

## Step 14 – Prova generale all'attivazione del mercatino

Quando si attiva un evento l'app controlla da sola che tutto sia pronto, invece di accorgersene al banco.

- [ ] Controlli eseguiti all'attivazione (in parallelo, pochi secondi, con il timer delle operazioni):
  - [ ] WooCommerce raggiungibile e tempo di risposta
  - [ ] Webhook degli ordini attivi (con la riattivazione automatica dello Step 13)
  - [ ] Database D1 raggiungibile
  - [ ] Brevo: chiave valida e lista presente (se l'invio è attivo)
  - [ ] Catalogo: prodotti senza prezzo o con giacenza negativa
  - [ ] Data dell'evento diversa da oggi (avviso, non errore)
- [ ] Risultato in una scheda con una riga per controllo (✓ / avviso / errore) e cosa fare per sistemarlo
- [ ] ⚠️ Decidere se un errore blocca l'attivazione o se basta "Attiva comunque" (proposta: non blocca, perché l'evento si può attivare anche il giorno prima)
- [ ] Dopo l'attivazione, promemoria del **carico** finché non è fatto (il carico arriva dopo l'attivazione, quindi non si può controllare prima)
- [ ] Pulsante "Ripeti la prova" nella pagina Eventi per l'evento attivo (es. la mattina del mercatino)
- [ ] Test dei controlli con WooCommerce e Brevo finti (tutto ok, servizio irraggiungibile, webhook disattivato)
- [ ] Commit e push

**Fatto quando**: attivando un evento si vede subito se c'è qualcosa da sistemare, e la prova si può ripetere.

---

## Step 15 – Accesso con operatore e nuova pagina di accesso

Deciso: **ognuno ha il suo nome utente e la sua password, scelti da lui** (Andrea, Gilda); la password in comune di oggi sparisce.

- [ ] Utenti su D1 (tabella `users`, migrazione): nome utente (unico, senza distinzione maiuscole/minuscole), nome visualizzato, hash della password, data di creazione e ultimo accesso; mai password in chiaro
  - [ ] ⚠️ Hash con PBKDF2 (Web Crypto, nessuna dipendenza) con sale per utente: scegliere le iterazioni restando nei 10 ms di CPU per richiesta del piano gratuito; il rallentamento dei tentativi già esistente resta, per utente e per IP
- [ ] **Primo avvio**: finché non esiste nessun utente, l'accesso avviene con la password in comune di oggi e porta subito a "Crea il tuo account" (nome utente, nome visualizzato, password ripetuta due volte); creato il primo utente, la password in comune non vale più
- [ ] **Account dell'altro operatore**: un utente già entrato crea l'account dell'altro con una password provvisoria; al primo accesso l'app chiede di sceglierne una nuova (e permette di cambiare il nome utente)
- [ ] **Il mio account**: ognuno può cambiare nome utente, nome visualizzato e password, confermando con la password attuale; cambiata la password, le altre sessioni di quell'utente vengono chiuse
- [ ] Regole: nome utente 3–30 caratteri (lettere, numeri, punto, trattino); password di almeno 8 caratteri; messaggi d'errore chiari
- [ ] ⚠️ Password dimenticata: senza email di recupero, la reimposta l'altro operatore con una provvisoria (come alla creazione); se entrambi la perdono, reset da terminale con `wrangler d1 execute` (documentato nel README)
- [ ] ⚠️ Decidere se serve poter disattivare o eliminare un utente (proposta: sì, solo per un utente diverso da sé e mai l'ultimo rimasto)
- [ ] Pagina di accesso rifatta: nome utente e password, il dispositivo ricorda l'ultimo nome utente; layout curato e già pensato per il telefono
- [ ] Utente salvato nella sessione firmata e mostrato nell'intestazione; "Esci" per cambiare operatore
- [ ] Schermata di blocco: mostra chi l'ha bloccata e si sblocca con la sua password; da lì l'altro operatore può entrare con le proprie credenziali (cambio operatore, carrello intatto)
- [ ] Le sessioni aperte con la vecchia password comune scadono: dopo il deploy si rientra con le nuove credenziali
- [ ] Operatore registrato su D1 (migrazione) per vendite, annullamenti, cambi di pagamento e spese; colonna "Operatore" nella pagina Vendite
- [ ] Commit e push

**Fatto quando**: ogni vendita e ogni modifica risultano fatte da Andrea o da Gilda.

---

## Step 16 – Vendite contemporanee da più dispositivi 🆕

Con l'app sul telefono è normale vendere in due contemporaneamente. Oggi una vendita scrive valori **assoluti** sia per i pezzi al banco (D1) sia per la giacenza WooCommerce: due vendite dello stesso prodotto a pochi secondi di distanza possono sovrascriversi, e un pezzo risulterebbe venduto due volte o non scalato.

Soluzione scelta: **un'operazione alla volta**. Mentre un operatore registra una vendita (circa 3 s), l'altro non può confermare e vede un avviso.

- [ ] **Blocco su D1** (tabella `locks`, migrazione): preso con una sola istruzione atomica (`INSERT … ON CONFLICT DO UPDATE … WHERE scaduto`), con operatore, dispositivo, tipo di operazione e scadenza; liberato a fine operazione, anche in caso di errore
- [ ] **Scadenza automatica** (~30 s): se un dispositivo si blocca o perde la rete a metà, la cassa non resta ferma
- [ ] Dopo aver preso il blocco, l'operazione **rilegge** giacenze e pezzi al banco: i valori scritti sono sempre aggiornati
- [ ] **Avviso all'altro operatore**: "Andrea sta registrando una vendita, attendi qualche secondo…" con il timer delle operazioni già esistente; nuovo tentativo automatico appena il blocco si libera (fino a ~20 s), poi messaggio con "Riprova"; il carrello non si tocca
- [ ] Il blocco vale solo durante la scrittura, non mentre si prepara il carrello: entrambi possono riempire il proprio carrello in parallelo
- [ ] Stesso blocco per tutte le operazioni che scrivono giacenze: vendita, annullamento, carico, chiusura evento, ordini online (webhook e recupero dello Step 13). Un ordine online che trova il blocco occupato riprova poco dopo; in ultima istanza lo recupera il controllo periodico
- [ ] Se nel frattempo l'altro ha venduto gli ultimi pezzi, la vendita si ferma con un messaggio chiaro (controllo già esistente sui pezzi al banco)
- [ ] Test: due vendite simultanee dello stesso prodotto (la seconda aspetta e scrive valori corretti), blocco scaduto ripreso, blocco liberato dopo un errore
- [ ] Commit e push

**Fatto quando**: con due dispositivi che confermano insieme, uno vende subito, l'altro vede l'avviso e vende subito dopo, con giacenze sempre corrette.

---

## Step 17 – App ottimizzata per il telefono

- [ ] ⚠️ Decidere i dispositivi da supportare (modello e sistema dei telefoni) e se il telefono serve per tutto o solo per la cassa
- [ ] Cassa sul telefono: griglia prodotti a tutta larghezza, barra in basso con totale e numero di pezzi che apre il carrello; pagamento e conferma raggiungibili con il pollice
- [ ] Navigazione tra le pagine (Cassa, Vendite, Carico, Eventi) con un menu adatto al telefono
- [ ] Pagina Vendite: le tabelle diventano schede impilate; menu "⋯" usabile al tocco
- [ ] Pagine Carico ed Eventi su una colonna, campi a tutta larghezza
- [ ] Tastiere giuste nei campi (`inputmode="decimal"` per gli importi, `email` per l'email del cliente), niente zoom automatico di iOS (testo dei campi ≥ 16 px)
- [ ] Aree di tocco di almeno 44 px, margini sicuri per notch e barra di sistema (`viewport-fit=cover`, `env(safe-area-inset-*)`)
- [ ] ⚠️ "Aggiungi a schermata Home" con icona e apertura a tutto schermo: basta un manifest, senza service worker (resta valida la scelta "sempre online")
- [ ] Il Mac resta com'è: nessun peggioramento del layout attuale
- [ ] Prova su telefono vero in locale (rete Wi-Fi, prodotto di test), poi online in sola lettura
- [ ] Commit e push

**Fatto quando**: una vendita completa (scelta prodotti, sconto, contanti con resto o SumUp, conferma) si fa comodamente con una mano dal telefono.

---

## Idee da valutare

Proposte non ancora decise; diventano step solo dopo il via.

- Nessuna per ora.
