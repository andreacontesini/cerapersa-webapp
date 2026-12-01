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
- **Nessun ordine di prova sul negozio** (compaiono nell'app WooCommerce con notifica): la logica degli ordini online si prova con notifiche firmate simulate.

---

## Da verificare

- [ ] **Cassa su un telefono vero** dopo il deploy dello Step 16 (provata solo con un iPhone 14 simulato): una vendita completa con una mano, tastiere giuste nei campi, nessuno zoom toccando i campi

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
