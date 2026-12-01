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
- **Nessun ordine di prova sul negozio** (compaiono nell'app WooCommerce con notifica): la logica degli ordini online si prova con notifiche firmate simulate.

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
- [ ] Icona sulla schermata Home e apertura a tutto schermo: vedi Step 18 (stesso manifest)
- [ ] Il Mac resta com'è: nessun peggioramento del layout attuale
- [ ] Prova su telefono vero in locale (rete Wi-Fi, prodotto di test), poi online in sola lettura
- [ ] Commit e push

**Fatto quando**: una vendita completa (scelta prodotti, sconto, contanti con resto o SumUp, conferma) si fa comodamente con una mano dal telefono.

---

## Step 18 – App installabile sul Mac (e sul telefono)

La webapp si installa come un'app vera e propria: icona nel Dock e nel Launchpad, finestra propria senza barra degli indirizzi, apertura con ⌘+Tab. È sempre la stessa webapp online: gli aggiornamenti arrivano da soli, nessun App Store, nessun service worker (resta valida la scelta "sempre online").

- [ ] **Manifest** (`app/manifest.ts`, convenzione di Next.js: leggere prima `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/manifest.md`): nome "Cerapersa – Cassa eventi", nome breve "Cassa", `start_url` sulla cassa, `display: "standalone"`, colori del sito
- [ ] **Icone**: PNG 192 e 512 px dal logo (anche versione "maskable" con margini) e `apple-touch-icon` 180 px per Safari e iPhone
- [ ] ⚠️ Manifest e icone raggiungibili **senza login** (escluderli da `src/proxy.ts`): il browser li scarica senza cookie, e un redirect al login impedisce l'installazione
- [ ] ⚠️ Manifest dinamico o file in `public/`: su Cloudflare le pagine generate alla build danno errore 500 (niente cache incrementale)
- [ ] Barra del titolo della finestra con il colore dell'app (`theme_color`) e titolo delle pagine adatto ("Cassa", "Vendite"…)
- [ ] Link esterni (es. WooCommerce) aperti nel browser, non dentro la finestra dell'app
- [ ] Prova di installazione sul Mac: **Safari** (File → Aggiungi al Dock) e **Chrome** (icona "Installa" nella barra degli indirizzi); sul telefono "Aggiungi a schermata Home"
- [ ] Istruzioni brevi nel README; nota: l'app installata con Safari ha cookie propri, quindi al primo avvio si rifà l'accesso
- [ ] Commit e push

**Fatto quando**: sul Mac la cassa si apre dal Dock in una finestra propria, con la sua icona, e funziona come nel browser.

---

## Idee da valutare

Proposte non ancora decise; diventano step solo dopo il via.

- Nessuna per ora.
