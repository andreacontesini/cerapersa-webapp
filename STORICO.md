# Storico – Cerapersa – Cassa eventi (v1.0)

> **Archivio.** Roadmap della versione 1.0, conclusa il 1° dicembre 2026 (tag `v1.0`). Non si aggiorna più: le cose da fare e le regole in vigore sono in [TODO.md](TODO.md). Alcune decisioni qui sotto sono state superate in seguito (vedi le note degli step e la sezione _Nice to have_).

Roadmap operativa completa. Ogni step si chiude con **commit + push** su GitHub.

**Legenda**

- `[ ]` da fare · `[x]` fatto · `[~]` in corso
- 🆕 = punto **non presente nelle specifiche originali**, aggiunto perché necessario
- ⚠️ = rischio o decisione da prendere prima di scrivere codice
- **Fatto quando** = criterio di accettazione dello step

---

## Regole di lavoro

- Lo sviluppo segue **questa lista, nell'ordine**.
- Ogni step si chiude con un **commit dedicato** (`Step N: …`) e push. Nessun commit che mescola due step.
- A fine step si spuntano qui le voci completate (nello stesso commit).

## Decisioni prese

- [x] **Eventi: nessuno storico, nessun prodotto tecnico, nessun plugin.** Serve solo l'evento attivo (id, nome, data), salvato nel metadato `_cp_event` **dei prodotti della cassa**, accanto a `_cp_event_stock`. L'evento attivo è quello presente sui prodotti; alla chiusura i due metadati si svuotano. Le vendite restano riconoscibili negli ordini tramite `_cp_event_id` / `_cp_event_name`.
- [x] **Niente ordini WooCommerce per le vendite della cassa** (decisione allo Step 7). Ogni vendita aggiorna direttamente su WooCommerce la giacenza totale (`stock_quantity`) e i pezzi al banco (`_cp_event_stock`) con un solo batch, e viene registrata in un database **Cloudflare D1** (gratuito, stesso account): righe, sconti, pagamento, evento, email del cliente. Conseguenze accettate: le vendite del mercatino non compaiono nei report/ordini di WooCommerce né negli account dei clienti; storico, annullamento e riepilogo leggono da D1
- [x] **Niente modalità offline.** L'app funziona sempre online: niente Dexie, niente service worker/PWA, niente coda di sincronizzazione. Senza rete la cassa blocca la vendita con un messaggio chiaro.
- [x] **Hosting gratuito, non Vercel.** Candidati: **Netlify** (piano gratuito, uso commerciale consentito, supporto nativo a Next.js) e **Cloudflare Workers** con OpenNext (piano gratuito). Si sceglie con un deploy di prova già allo Step 1, non alla fine.
- [x] **Prezzi IVA inclusa.** Il prezzo mostrato in cassa è quello finale pagato dal cliente. Verificato allo Step 0: il calcolo tasse in WooCommerce è **disattivo**, quindi le righe si inviano col prezzo finale.
- [x] **Nessun documento fiscale.** L'app registra le vendite e non emette scontrini.
- [x] **Niente staging: si lavora sul sito live** con un **prodotto di test dedicato**. Di conseguenza:
  - durante lo sviluppo le scritture su WooCommerce sono **limitate al prodotto di test** da una variabile d'ambiente (`WOO_WRITE_ALLOWLIST`);
  - gli ordini di prova si annullano/eliminano subito dopo ogni test;
  - backup del sito prima del primo test di scrittura.

---

## Step 0 – Prerequisiti WooCommerce 🆕

- [x] **Backup** completo del sito live
- [x] Creare il **prodotto di test**: #1228 "Prodotto di test cassa" (semplice, scorte attive, in saldo 18 € / 32 €, pubblicato con visibilità catalogo **nascosta**: acquistabile online solo con il link diretto)
- [x] Annotare l'id del prodotto di test in `.env.local`
- [x] Generare le chiavi REST (lettura/scrittura) e salvarle in `.env.local`
- [x] Verificare HTTPS e `/wp-json` raggiungibile; **l'URL va scritto con `www`** (`https://www.cera-persa.it`): senza, il redirect fa perdere le credenziali
- [x] Verificare che firewall o plugin di sicurezza non blocchino le chiamate REST
- [x] Controllare il catalogo: 41 prodotti, tutti semplici; 31 pubblicati, 9 in bozza, più il prodotto di test; nessun backorder
- [x] **Regola per i prodotti senza gestione scorte** (oggi solo Palo Santo 3pz #964): compaiono in Carico con una quantità facoltativa e senza massimo (non hanno un totale su WooCommerce). Se contati, in cassa si comportano come gli altri (la vendita scala i pezzi al banco, a zero si bloccano); se lasciati vuoti ("non contati") sono sempre vendibili. Non scalano mai la giacenza WooCommerce
- [x] Giacenze a 0 su 27 prodotti pubblicati: confermate come corrette (prodotti esauriti, non disponibili in cassa)
- [x] **Tasse disattivate** in WooCommerce (`calc_taxes = no`): le righe si inviano col prezzo finale, nessuno scorporo IVA
- [x] Email "Nuovo ordine" all'admin attiva → **da bloccare solo per gli ordini della cassa** (Step 7)
- **Fatto quando**: backup fatto, prodotto di test creato, chiavi in `.env.local`, catalogo verificato. ✅

---

## Step 1 – Setup progetto ✅

- [x] Progetto Next.js (App Router, TypeScript) con Tailwind e shadcn/ui
- [x] ESLint e Prettier, struttura delle cartelle
- [x] README e `.env.example`
- [x] Repository GitHub collegato
- [x] Commit e push
- [x] 🆕 Leggere le guide in `node_modules/next/dist/docs/`: questa versione di Next.js (16) ha cambiamenti incompatibili con le precedenti (es. `middleware.ts` diventa `proxy.ts`, solo runtime Node.js: l'adattatore Cloudflare lo supporta, da provare allo Step 3; `cookies()`/`headers()`/`params` solo asincroni)
- [x] 🆕 Impostare **Vitest** per i test unitari della logica di business (sconti, giacenze, IVA)
- [x] 🆕 GitHub Actions: lint, typecheck, test, build e **`npm run cf:size`** a ogni push (la CI fallisce se il Worker supera il limite)
- [x] 🆕 Validazione delle variabili d'ambiente con Zod (`src/lib/env.ts`), al primo utilizzo e per gruppi (WooCommerce, accesso, webhook), con errore chiaro che elenca le variabili mancanti
- [x] 🆕 Fuso orario fisso `Europe/Rome` per date di eventi e ordini (`src/lib/time.ts`, testato anche con fuso diverso)
- [x] 🆕 Configurazione Cloudflare Workers (OpenNext), worker `cerapersa`; build locale ok, ~0,95 MiB compressi su 3 MiB
- [x] 🆕 Script `npm run cf:size`: misura il Worker compresso, avviso oltre l'80% del limite, errore oltre il 100%
- [x] 🆕 Lockfile compatibile con npm 10 (Cloudflare usa npm 10.9.2, in locale c'è npm 11): dopo ogni modifica alle dipendenze verificare con `npx npm@10.9.2 ci --ignore-scripts --dry-run`; la CI dovrà usare la stessa versione di npm di Cloudflare
- [x] 🆕 **Deploy di prova** su Cloudflare Workers (piano gratuito): online e funzionante, pubblicazione automatica a ogni push su `main`; Netlify non necessario
- [x] Commit e push

---

## Step 2 – Connessione a WooCommerce ✅

- [x] Verificare la connessione con una sola lettura (nessuna scrittura)
- [x] Client WooCommerce lato server con fetch tipizzato (`src/lib/woo/`), con `import "server-only"`
- [x] 🆕 **Protezione del live**: ogni scrittura (prodotti e ordini) passa da un controllo che, se `WOO_WRITE_ALLOWLIST` è impostata, blocca le modifiche a prodotti non elencati. In sviluppo contiene solo il prodotto di test; in produzione resta vuota
- [x] 🆕 Gestione errori del client: timeout, nuovi tentativi su errori di rete o 5xx, messaggi di errore leggibili
- [x] 🆕 Paginazione (`per_page=100`) per non perdere prodotti
- [x] 🆕 Tipi TypeScript per Product, Order, LineItem e MetaData, con lettura sicura di `_cp_event_stock` (assente → 0) e `_cp_event` (assente → nessun evento)
- [x] Endpoint `GET /api/products`: prodotti, prezzi, stock totale, giacenza evento, giacenza casa calcolata, categorie, immagine
- [x] 🆕 Prodotti in cassa: solo quelli **pubblicati** (le bozze no); il prodotto di test compare solo in sviluppo ed è **escluso in produzione** tramite `WOO_TEST_PRODUCT_ID` (è pubblicato, quindi non basta filtrare per stato); i prodotti senza gestione scorte sono **sempre vendibili**, senza giacenza evento
- [x] 🆕 Decodificare le entità HTML nei nomi (es. `Bergamot &amp; Pepper`)
- [x] 🆕 Verificare con un test reale che WooCommerce **accetti e restituisca** i metadati che iniziano con `_` (es. `_cp_event_stock`) via REST
- [x] 🆕 Test unitari: calcolo giacenza casa = totale − evento (mai negativa)
- [x] Commit e push
- **Fatto quando**: `/api/products` restituisce i prodotti con le tre giacenze corrette. ✅ (31 pubblicati + prodotto di test in modalità test)
- Note:
  - **Modalità test** = `WOO_WRITE_ALLOWLIST` non vuota: il prodotto di test compare in cassa e si può scrivere solo su di lui. Allowlist vuota = produzione
  - Verificato sul live (#1228): WooCommerce accetta `_cp_event_stock` e `_cp_event` (oggetto JSON restituito come oggetto), `stock_quantity` non cambia; valori riportati a vuoto
  - Le notifiche push Brevo sono disattivate sui prodotti (`sib_push_send_notification = 0`): aggiornare i metadati non invia nulla
  - I POST non vengono ritentati (niente ordini doppi); il batch dei prodotti sì, perché idempotente

---

## Step 2b – Base grafica 🆕 ✅

- [x] Logo vettoriale ricavato dal logo del sito (600px, vettorializzato): `public/brand/logo-stacked.svg` (su due righe) e `public/brand/logo-horizontal.svg` (orizzontale), colore `currentColor` per usarlo in qualsiasi tinta
- [x] Correggere il bug dei font (`--font-sans: var(--font-sans)` in `globals.css`)
- [x] Stile del sito: colori del negozio (font: **Inter**, scelto per la leggibilità in cassa al posto di Poppins) — antracite caldo `#3b3738`, crema `#fcfaf6`, salvia `#bbbfb4`, grigio `#909097`
- [x] Componente `<Logo>` e favicon/icona coerenti
- [x] Struttura comune delle pagine: intestazione con logo e nome evento, menu Cassa / Carico / Vendite / Eventi, stato della connessione
- [x] Componenti a misura di banco: pulsanti e campi grandi, contrasto leggibile, utilizzabili col trackpad
- [x] Pagina di prova `/stile` con tutti i componenti, **approvata** prima di usarli negli step successivi
- [x] Verificare `npm run cf:size` (1,10 MiB su 3 MiB) (i font e le immagini in `public/` non pesano sul Worker)
- [x] Commit e push
- Note: tessere prodotto con un segmento per pezzo al banco (ambra all'ultimo pezzo, barra continua per i prodotti sempre disponibili); solo tema chiaro; testo secondario `#67636a` perché `#909097` sul crema non è abbastanza leggibile

---

- Affinamento grafico (dopo lo Step 5): scala tipografica unica in `globals.css` (con Inter: 12/13/14/15/17/20/26/36 px, testo base 14), pesi 400/500/600, angoli 4/6/8 px, controlli a 36 px, grandi a 40 px, "Conferma vendita" a 48 px, barra superiore 56 px; niente più misure arbitrarie nei componenti. Pagina `/stile` aggiornata con la scala

---

## Step 3 – Protezione accesso ✅

- [x] Pagina di login con una sola password (`APP_PASSWORD`)
- [x] Cookie di sessione firmato (`SESSION_SECRET`), `HttpOnly`, `Secure`, `SameSite=Lax`
- [x] Protezione di tutte le pagine e le API (in Next 16 tramite `proxy.ts`, verificare nella documentazione)
- [x] 🆕 Confronto della password in tempo costante (`timingSafeEqual`)
- [x] 🆕 Limite ai tentativi di login sbagliati (rallentamento progressivo)
- [x] 🆕 Sessione lunga (es. 30 giorni): la cassa non deve chiedere il login a metà mercatino
- [x] 🆕 Pulsante Logout
- [x] 🆕 Escludere dalla protezione: `/login`, il webhook (protetto dalla firma)
- [x] Commit e push
- **Fatto quando**: senza login non si vede nessuna pagina e nessuna API risponde (401). ✅ Verificato con `next dev` e con il runtime Cloudflare (`wrangler dev`)
- Note:
  - Firma HMAC-SHA256 con Web Crypto; confronto della password in tempo costante con `crypto.subtle.verify`
  - Cambiando `APP_PASSWORD` (o `SESSION_SECRET`) tutte le sessioni aperte decadono
  - Doppio controllo: `src/proxy.ts` per tutte le richieste + verifica della sessione nelle API (`unauthorizedResponse()`), come raccomandato da Next 16
  - Rallentamento progressivo per IP (0,5 s → 10 s) in memoria: best effort, ogni istanza del Worker ha la sua memoria
  - Se mancano `APP_PASSWORD` (min. 12 caratteri) o `SESSION_SECRET` (min. 32) l'app risponde 500 a tutto: meglio bloccata che aperta
  - Il proxy aggiunge ~0,3 MiB al Worker (1,40 MiB su 3)

---

## Step 4 – Gestione eventi ✅

- [x] Pagina Eventi: creare un evento (nome, data) e impostarlo come attivo
- [x] Salvare l'evento attivo su WooCommerce: metadato `_cp_event` = `{ id, name, date }` scritto con un batch update su tutti i prodotti della cassa (id generato come UUID)
- [x] 🆕 Lettura dell'evento attivo dai prodotti; se i prodotti riportano eventi diversi (salvataggio interrotto) mostrare un avviso e permettere di ripararlo
- [x] 🆕 Un solo evento attivo alla volta: non se ne crea un altro finché quello corrente non è chiuso (Step 5)
- [x] ~~🆕 Nessuno storico degli eventi: alla chiusura `_cp_event` si svuota (la chiusura è allo Step 5)~~ — superato: gli eventi sono passati su D1 con lo storico dei conclusi (_Eventi futuri_, _Evento e pezzi al banco spostati in D1_)
- [x] 🆕 Nome dell'evento attivo sempre visibile nell'intestazione della cassa; senza evento attivo la cassa invita a crearne uno
- [x] Commit e push

---

- Note:
  - Evento modificabile (nome e data) mantenendo lo stesso id: le vendite restano collegate
  - In modalità test l'evento si scrive solo sul prodotto di test; verificato sul live che gli altri prodotti restano intatti
  - Ogni Server Action verifica la sessione (sono raggiungibili anche con POST diretti); regole controllate su dati letti al momento da WooCommerce
  - Evento nell'intestazione caricato in streaming (Suspense): la pagina non aspetta WooCommerce
  - Nessuna cache tra richieste: una cache per istanza non si svuotava tra Server Action e rendering

---

## Step 5 – Giacenza evento ✅

- [x] Pagina di carico: lista prodotti per categoria con totale, casa ed evento, e input per i pezzi portati
- [x] Validazione: la giacenza evento non supera il totale (né lato client né lato server)
- [x] Salvataggio di `_cp_event_stock` con batch update (`POST /products/batch`)
- [x] 🆕 Rileggere i valori da WooCommerce subito prima del salvataggio: se il totale è cambiato nel frattempo (ordine online), avvisare
- [x] 🆕 Scorciatoie: "porta tutto", "azzera", +/−
- [x] 🆕 Stampa o esportazione della lista di carico (cosa mettere negli scatoloni)
- [x] Pulsante "Chiudi evento" che azzera tutte le giacenze evento (WooCommerce resta invariato)
- [x] 🆕 "Chiudi evento" con conferma e **bloccato** se ci sono avvisi di ordini online non gestiti (controllo predisposto in `pendingOnlineAlerts()`, da collegare allo Step 9)
- [x] 🆕 Prima di azzerare, mostrare la lista del rimanente da riportare a casa
- [x] 🆕 "Chiudi evento" svuota anche `_cp_event` su tutti i prodotti, nello stesso batch
- [x] Commit e push

---

- Note:
  - Prodotti esauriti nascosti per default (con interruttore "Mostra anche gli esauriti")
  - Prodotti senza giacenza gestita: quantità facoltativa senza massimo (999), "Svuota" = non contato; alla chiusura tornano non contati (`_cp_event_stock` vuoto)
  - Si salvano solo le righe modificate; se un totale è cambiato nel frattempo nulla viene scritto e la pagina mostra cosa è cambiato
  - Chiusura: ripulisce `_cp_event_stock` e `_cp_event` su tutti i prodotti che li hanno (anche se non più in cassa), in un solo batch
  - Verificato sul live (#1228): carico 5, conflitto con totale cambiato, stampa, chiusura; totale WooCommerce invariato

---

## Step 6 – Interfaccia cassa ✅

- [x] Griglia a pulsanti grandi per categoria e profumazione, con la giacenza evento visibile
- [x] Prodotti a zero disattivati
- [x] 🆕 Non si può aggiungere al carrello più pezzi della giacenza evento disponibile
- [x] Carrello con Zustand: quantità, rimozione, totale
- [x] 🆕 Carrello salvato (persist) in modo da non perderlo con un ricaricamento della pagina
- [x] Sconto per riga, in euro o in percentuale
- [x] 🆕 Regole dello sconto: mai sotto zero, percentuale tra 0 e 100, arrotondamento al centesimo; **calcoli in centesimi interi**, mai con numeri decimali
- [x] 🆕 Test unitari di carrello e sconti
- [x] Scelta del metodo di pagamento: Contanti o SumUp
- [x] 🆕 Contanti: calcolo del resto (importo ricevuto → resto da dare)
- [x] 🆕 SumUp: mostrare in grande l'importo da battere sul telefono, con conferma "pagamento riuscito"
- [x] 🆕 Ricerca rapida per nome prodotto
- [x] 🆕 Controllo connessione: senza rete (o con WooCommerce irraggiungibile) banner rosso e pulsante "Conferma vendita" disattivato
- [x] 🆕 Giacenze aggiornate dal server a intervalli regolari (30 s), al ritorno sulla finestra e al ritorno della rete; dopo ogni vendita: Step 7
- [x] 🆕 Layout pensato per il Mac (schermo del portatile), pulsanti grandi, utilizzabile anche con il trackpad
- [x] Commit e push

---

- Note:
  - Griglia: solo prodotti al banco o sempre disponibili (interruttore per gli altri), filtri per categoria, ricerca (Invio aggiunge se c'è un solo risultato)
  - Carrello salvato nel browser e legato all'evento: se l'evento cambia si svuota; se le giacenze scendono si adegua e avvisa
  - Sconto per riga: % intera 1-100 o importo in euro sulla riga; calcoli in centesimi
  - Contanti: importo facoltativo, cifre rapide ("Esatto" e tagli interi 20, 30 … 100 € maggiori del totale), resto; SumUp: importo da battere e conferma obbligatoria
  - Totale del carrello a 26 px
  - "Conferma vendita" pronta ma la creazione dell'ordine è allo Step 7
  - Grafica rivista insieme: scala 12/13/14/15/17/20/26/36 px, elementi secondari più piccoli, barra in alto 48 px, pulsanti con leggera profondità e controllo a segmenti

---

## Step 7 – Registrazione vendita (senza ordine WooCommerce) ✅

- [x] Esperimento sugli ordini REST (prodotto di test, poi eliminati): bozza → completato scala la giacenza una volta, annullato la ripristina, attribuzione "Origine" accettata. Scartato per lentezza (~16 s a vendita, ogni chiamata all'hosting costa 1,3–3 s) e per scelta: niente ordini del mercatino su WooCommerce
- [x] Database **D1** `cerapersa-cassa` creato su Cloudflare e collegato al Worker (`d1_databases`, binding `DB`) — id `b0df2629-886f-4f17-88d6-60087a6280fe`
- [x] Migrazione SQL: tabelle `sales` (id vendita, evento, data, pagamento, totali in centesimi, email cliente, stato, piano giacenze, applicata) e `sale_lines` (prodotto, nome, quantità, prezzo, sconto, totale riga)
- [x] Migrazioni applicate automaticamente a ogni deploy (comando di deploy di Workers Builds) e in locale (`npm run db:migrate:local`): deploy command `npx wrangler d1 migrations apply DB --remote && npx opennextjs-cloudflare deploy`
- [x] D1 anche in sviluppo locale (`initOpenNextCloudflareForDev`)
- [x] Server action che registra la vendita: rilettura dei soli prodotti del carrello, controllo di evento, prezzi, pezzi al banco e totale; registrazione su D1; un solo batch su WooCommerce (giacenza totale per i prodotti gestiti + pezzi al banco per quelli contati); vendita segnata come applicata
- [x] Idempotenza: id della vendita (UUID dal browser) come chiave su D1; un nuovo tentativo riprende la stessa vendita e riapplica gli stessi valori finali (assoluti), senza doppioni
- [x] Prodotti senza gestione scorte: nessuna giacenza WooCommerce da scalare; pezzi al banco scalati solo se contati
- [x] Modalità test: solo prodotti dell'allowlist
- [x] Email del cliente salvata su D1 (per Brevo, in fondo alla lista)
- [x] Pulsante disattivato durante l'invio; in caso di errore il carrello resta intatto e si può ritentare
- [x] Messaggio di conferma (numero vendita, incasso, resto) e svuotamento del carrello; giacenze aggiornate subito dopo
- [x] ⚠️ Rischio accettato: tra la lettura e la scrittura della giacenza (pochi secondi) un ordine online contemporaneo potrebbe essere sovrascritto; da ridurre allo Step 9 con il webhook
- [x] Test con SQL vero (`node:sqlite`) e WooCommerce finto
- [x] Commit e push

---

- Note:
  - Verificato in locale sul live (prodotto di test): vendita in **3,3 s** (prima 16,4 s con gli ordini), giacenza 42→40 e pezzi al banco 6→4, nessun ordine creato, vendita n. 1 su D1 con righe, sconto, contanti ricevuti ed email; poi ripristinato
  - Il segno `stock_applied` permette di riprendere una vendita rimasta a metà con un nuovo tentativo dalla cassa

---

## ~~Step 8 – Offline~~ (rimosso)

Rimosso per scelta: l'app funziona sempre online. Il controllo della connessione è allo Step 6, la protezione dai doppioni allo Step 7.

---

## Step 9 – Ordini online durante l'evento ✅

- [x] Webhook WooCommerce verso `/api/webhooks/woo` (argomenti **Ordine creato** e **Ordine aggiornato**), con verifica della firma HMAC (`X-WC-Webhook-Signature`, confronto in tempo costante)
- [x] Risposta immediata (200) e lavoro in background con `after()`: WooCommerce disattiva i webhook lenti o in errore; risposta 200 al "ping" di creazione
- [x] Si considerano solo gli ordini in lavorazione, in sospeso o completati (giacenza già scalata da WooCommerce); quelli in attesa di pagamento vengono ignorati
- [x] Formula: casa prima = giacenza attuale + quantità ordinata − pezzi al banco; se non bastano, i mancanti si prendono dal banco (anche in parte, es. 3 ordinati, 1 a casa → 2 dal banco)
- [x] Idempotenza: tabella D1 `online_orders` (presa in carico prima di scrivere, valori finali riapplicabili); notifiche ripetute ignorate
- [x] Avvisi su D1 (`online_alerts`), mostrati nella cassa tramite il controllo ogni 30 s già esistente, con "Messo da parte"
- [x] Il banner mostra numero d'ordine, cliente (nome e iniziale), prodotto e quantità
- [x] `pendingOnlineAlerts()` collegato: "Chiudi evento" bloccato finché ci sono avvisi aperti
- [x] Ordine poi annullato, rimborsato o fallito: pezzi rimessi al banco (se l'evento è ancora lo stesso); avviso chiuso se non ancora gestito, altrimenti avviso "Rimetti al banco"
- [x] Webhook ignorato se non c'è un evento attivo; prodotti senza giacenza gestita esclusi
- [x] Verificato in locale con webhook firmati sul prodotto di test: ping, firma sbagliata (401), ordine non pagato ignorato, 2 pezzi presi dal banco con avviso, notifica ripetuta ignorata, "Messo da parte", annullamento con "Rimetti al banco", chiusura bloccata; poi ripristinato
- [x] **Configurazione**: segreto `WOO_WEBHOOK_SECRET` su Cloudflare e due webhook in WooCommerce ("Cassa – ordine creato", "Cassa – ordine aggiornato") con lo stesso segreto
- [x] Prova online con un ordine vero del prodotto di test (#1231): pezzi presi dal banco in 13 s con banner "Metti da parte"; annullato → pezzi rimessi al banco in 93 s e avviso chiuso; ordine eliminato e prodotto ripristinato
- [x] Commit e push
- Note:
  - WooCommerce invia i webhook tramite le sue operazioni pianificate: possono arrivare con qualche secondo o minuto di ritardo se il sito ha poco traffico
  - Rischio residuo: una vendita al banco scrive la giacenza totale assoluta; se un ordine online dello stesso prodotto arriva negli stessi 2-3 secondi, il suo scalo può essere sovrascritto

---

## Velocità delle pagine 🆕 ✅

- [x] Misura iniziale online: 2–4 s per pagina con dati (lettura del catalogo da WooCommerce, ripetuta per pagina e intestazione)
- [x] Copia del catalogo su D1 (`catalog_cache`, migrazione 0003): pagine e controllo della cassa leggono la copia; aggiornata in background dopo 15 s, riletta subito solo se assente o più vecchia di 10 minuti
- [x] Una sola lettura per richiesta; copia corretta subito dopo vendita e carico, rifatta dopo modifiche all'evento e ordini online
- [x] Lavoro in background con `ctx.waitUntil` di Cloudflare: `after()` faceva aspettare alcune pagine (punte di 4–8 s)
- [x] Schermata di caricamento immediata al cambio pagina
- [x] Risultato online: ~0,8 s per pagina con dati, senza punte. Il resto è il costo fisso di Cloudflare Workers + Next.js (anche le pagine senza dati rispondono in 0,3–0,7 s)

---

## Step 10 – Storico e annullamento ✅

- [x] Pagina Vendite: vendite dell'evento attivo lette da D1, dalla più recente (numero, ora, prodotti, sconti, email, pagamento, totale); in cima numero di vendite, contanti / SumUp e incassato
- [x] Annullamento con conferma: vendita segnata come annullata su D1, giacenza totale e pezzi al banco ripristinati su WooCommerce; le vendite annullate restano visibili, barrate
- [x] 🆕 Annullamento idempotente: i valori finali (attuale + pezzi venduti) si salvano nella vendita prima di scrivere (migrazione 0004), un nuovo tentativo riscrive gli stessi valori
- [x] 🆕 Un annullamento non si ripete; solo vendite dell'evento attivo; modalità test rispettata
- [x] 🆕 "Correggi pagamento" (contanti ↔ SumUp) senza annullare la vendita
- [x] 🆕 Copia del catalogo corretta subito dopo l'annullamento
- [x] Verificato in locale sul prodotto di test: 2 vendite (3 pezzi), correzione del pagamento, annullamento della vendita da 2 pezzi (giacenza 39→41, banco 5→7); poi ripristinato
- [x] Commit e push

---

- Pagina riorganizzata (su richiesta): riepilogo in alto con **Incassi**, **Spese** (aggiungibili e rimovibili, voci rapide "Costo evento", "Benzina", "Parcheggio", "Pranzo"; tabella D1 `event_expenses`, migrazione 0005) e **Bilancio** (incassato − spese = netto); sotto la tabella delle vendite con colonne allineate e azioni in un menu "⋯" per riga (Cambia in Contanti/SumUp, Annulla vendita… con conferma)

---

## Step 11 – Riepilogo evento ✅

- [x] Totale incassato, diviso tra contanti e SumUp (da D1) — nella pagina Vendite
- [x] 🆕 Spese dell'evento e bilancio netto — nella pagina Vendite
- [x] Pezzi venduti per prodotto (tabella nella pagina Vendite, dal più venduto, con totale)
- [x] 🆕 Riepilogo dell'evento attivo, mostrato anche prima di "Chiudi evento" (vendite, incassato, spese, netto e link al riepilogo completo)
- [x] 🆕 Totale sconti concessi e numero di vendite (scontrino medio)
- [x] 🆕 Quadratura di cassa: contanti incassati e SumUp totali (riquadro Incassi)
- [x] Commit e push

---

- [x] 🆕 Eliminazione di un evento concluso dallo storico con tutte le sue statistiche (vendite, righe, spese, pezzi al banco, ordini online e avvisi), con conferma; solo D1, le giacenze su WooCommerce non cambiano

---

## Nice to have

- [x] **Schermata di blocco**: pulsante "Blocca" in alto; la sessione firmata diventa "bloccata" (anche lato server: pagine reindirizzate a `/blocco`, API con 423); si sblocca solo con la password (stesso rallentamento dei tentativi del login), poi si torna alla pagina di prima con il carrello intatto. Cancellare i cookie non sblocca: porta al login
  - Blocco automatico per inattività: non attivato (scomodo al banco); da aggiungere se richiesto, con tempo a scelta
- [x] **Eventi futuri**: eventi su D1 (migrazione 0006) in programma, attivo (uno solo, vincolo nel database) o concluso; pagina Eventi con evento attivo, prossimi eventi (Attiva / Modifica / Elimina), nuovo evento con luogo facoltativo ("Crea e attiva" o "Salva tra i prossimi"), eventi conclusi con vendite, incassato, netto e link al riepilogo
- [x] **Evento e pezzi al banco spostati in D1** (migrazione 0007, tabella `event_stock`): su WooCommerce resta solo la giacenza totale. Carico, attivazione e chiusura scrivono solo su D1; le vendite scrivono su WooCommerce solo la giacenza dei prodotti gestiti; il webhook degli ordini online non scrive più su WooCommerce. Importazione una tantum dei vecchi metadati `_cp_event`/`_cp_event_stock`, poi svuotati. Eliminata la "riparazione evento" (non può più capitare). Corretto il testo della pagina Carico (il negozio online vende sulla giacenza totale)
- [x] **Brevo**: nel carrello blocco "Cliente" con nome, cognome ed email (facoltativi, salvati con la vendita, migrazione 0008). Dopo una vendita con email il contatto viene creato o aggiornato su Brevo (`updateEnabled`: esiste → aggiornato, non esiste → creato) con attributi FIRSTNAME, LASTNAME, EVENTO e lista 6 "Cerapersa - WooCommerce"; nome e cognome vuoti non sovrascrivono quelli presenti. Invio in background; se fallisce la vendita segna l'errore e la cassa ritenta ogni 30 s. Senza `BREVO_API_KEY` l'invio è spento
  - [x] Configurazione: chiave API (blocco per IP disattivato su Brevo, necessario per Cloudflare), lista 6 "Cerapersa - WooCommerce", attributi FIRSTNAME/LASTNAME/EVENTO; variabili su Cloudflare
  - [x] Prova con un contatto temporaneo: creato su Brevo con nome, cognome, evento e lista 6; vendita segnata come inviata
- [x] **Disattivazione dell'evento attivo**: pulsante "Disattiva" nella pagina Eventi, solo se l'evento non ha vendite valide (le annullate non contano) né avvisi di ordini online da gestire; con conferma, l'evento torna tra i prossimi e il carico (pezzi al banco) si svuota; spese e giacenze WooCommerce non cambiano. Eliminando poi un evento in programma si eliminano anche le sue vendite annullate e le spese
- [x] **Timer delle operazioni**: le operazioni che scrivono (vendita, annullamento, cambio pagamento, carico, chiusura, eventi, spese, avvisi) mostrano un avviso con secondi trascorsi, stima del tempo che manca e barra di avanzamento; compare solo oltre mezzo secondo e lascia il posto all'esito

---

## Step 12 – Deploy

- [x] Deploy su Cloudflare Workers già attivo: si mantiene così (decisione dell'utente)
- [x] Chiavi REST e webhook WooCommerce: si mantengono quelli attuali (decisione dell'utente)
- [x] Prova completa online in modalità test, in autonomia (prodotto di test): evento → carico (WooCommerce invariato) → vendita contanti 2 pezzi (3,3 s) → vendita SumUp con sconto 10% (3,3 s) → spesa → correzione pagamento → annullamento (3,3 s) → riepilogo e prodotti venduti → chiusura (4,4 s) → eliminazione dallo storico; nessun ordine creato su WooCommerce; giacenza riportata al valore di partenza (40)
- [x] Ordini online: logica verificata con notifiche firmate in locale e webhook online già provato (ordine #1231); niente nuovi ordini veri
- [x] Nome dell'app: "Cerapersa – Cassa eventi"
- [x] **Passaggio in produzione**: su Cloudflare rimossa `WOO_WRITE_ALLOWLIST` (unica variabile cambiata; senza variabile = produzione) → si vendono tutti i prodotti, il prodotto di test sparisce dalla cassa
- [x] Verifica in sola lettura dopo il passaggio: 31 prodotti in cassa (32 pubblicati su WooCommerce meno quello di test), prodotto di test escluso, avviso "Modalità test" sparito da tutte le pagine, nessuna scrittura sui prodotti veri
- [x] Commit, push e tag `v1.0`

---

## Step 13 – Ordini online sempre ricevuti 🆕 ✅

WooCommerce **disattiva da solo** un webhook dopo alcune consegne fallite di fila: da quel momento nessun ordine avrebbe più scalato i pezzi dal banco, senza avvisi. Il webhook resta la via veloce, ma non è più l'unica.

- [x] **Recupero periodico degli ordini** (`src/lib/online-sync.ts`): con un evento attivo il server legge gli ordini modificati dopo l'ultimo controllo (`GET /orders?modified_after=…&modified_before=…&dates_are_gmt=true`) e li passa a `handleOnlineOrder`, idempotente grazie a `online_orders`: un ordine già arrivato col webhook viene ignorato, uno perso viene recuperato (anche gli annullamenti)
  - [x] Si considerano solo ordini **modificati dopo l'attivazione dell'evento**: lo stesso criterio del webhook, che riceve anche ordini creati prima ma pagati durante l'evento
  - [x] Ordini dell'ultimo minuto lasciati al webhook; 5 minuti di sovrapposizione tra un controllo e l'altro (orologi non allineati)
  - [x] Punto di partenza salvato su D1 (tabella `sync_state`, migrazione 0009), per evento; al primo controllo si parte dall'attivazione; in caso di errore il punto non avanza e si ritenta al giro dopo
  - [x] Avviato dal controllo della cassa ogni 30 s (`/api/products`), ma al massimo ogni **90 s** (turno atomico su D1, valido anche con più dispositivi) e in background (`ctx.waitUntil`): la cassa non aspetta WooCommerce
  - [x] Cron Trigger di Cloudflare valutato e **non adottato**: con OpenNext servirebbe un punto d'ingresso personalizzato del Worker, e a cassa chiusa non serve; alla riapertura il recupero riparte dall'ultimo controllo e prende tutto quello che manca
- [x] **Controllo e riattivazione dei webhook** ogni **5 minuti**: si leggono i webhook (`GET /webhooks`) diretti a `/api/webhooks/woo`; se "Ordine creato" o "Ordine aggiornato" non sono attivi si rimettono in `active`; se mancano o non si riattivano, avviso nella pagina Eventi (gli ordini arrivano comunque col controllo periodico)
  - [x] Verificato in sola lettura che la chiave REST attuale legge webhook e ordini; la riattivazione (`PUT webhooks/{id}`) è provata solo con WooCommerce finto, perché online i webhook erano attivi e non si è voluto disattivarli
- [x] **Il webhook non fallisce più**: risponde 200 anche senza segreto configurato o con un corpo illeggibile (prima 500/400, che contano come consegne fallite); resta 401 solo per la firma sbagliata
- [x] Pagina Eventi, sotto l'evento attivo: "Ordini online controllati alle hh:mm · webhook attivi", ultima riattivazione automatica, problemi in rosso
- [x] Cassa: avviso rosso se gli ordini online non si riescono a controllare da oltre 10 minuti
- [x] Test con SQL vero e WooCommerce finto (11): turno atomico, ordine perso recuperato, ordine già gestito ignorato, annullamento recuperato, filtri per data e ripartenza dall'ultimo controllo, nessuna lettura senza evento, webhook disattivato riattivato, tutto attivo senza scritture, webhook mancante segnalato, errore e avviso dopo 10 minuti, avviso che sparisce al controllo riuscito
- [x] Prova sul WooCommerce vero in sola lettura (database in memoria): filtri accettati, 2 ordini letti ed elaborati in 3,6 s, webhook attivi letti in 1 s, nessuna scrittura
- [x] Worker: 1,71 MiB su 3 MiB
- [x] Commit e push

---

## Step 14 – Prova generale all'attivazione del mercatino ✅

Quando si attiva un evento l'app controlla da sola che tutto sia pronto, invece di accorgersene al banco.

- [x] Controlli eseguiti subito dopo l'attivazione ("Crea e attiva" e "Attiva"), ~2,7 s, con il timer delle operazioni (`src/lib/preflight.ts`):
  - [x] WooCommerce raggiungibile e tempo di risposta (lento oltre 4 s); misurato **da solo**, prima degli altri: in parallelo l'hosting serve le richieste in coda e il tempo risultava gonfiato (4,8 s invece di 1,1 s). Un solo tentativo, 8 s al massimo; se non risponde, i controlli che lo usano si saltano invece di aspettare altri timeout
  - [x] Webhook degli ordini attivi, con la riattivazione automatica dello Step 13
  - [x] Database D1 raggiungibile
  - [x] Brevo: chiave valida e lista presente, in sola lettura (`GET /contacts/lists/{id}`); spento o configurato male indicato
  - [x] Prodotti: pubblicati ma **senza prezzo** (oggi spariscono in silenzio dalla cassa), a prezzo 0 €, giacenza negativa; catalogo riletto, così la copia è già aggiornata
  - [x] Data dell'evento diversa da oggi (avviso: futura "ripeti la prova la mattina", passata "correggila")
- [x] Scheda "Prova generale" nella pagina Eventi sotto l'evento attivo: una riga per controllo (✓ / avviso / errore), cosa fare per sistemarlo, riepilogo "Tutto pronto" o "N cose da sistemare", ora dell'ultima prova; risultato salvato su D1 (`sync_state`)
- [x] Deciso: **non blocca** l'attivazione (l'evento si può attivare anche giorni prima); se la prova fallisce l'evento resta attivo
- [x] Promemoria del **carico** finché non è fatto: riga nella scheda e avviso in cassa con "Vai al carico". Carico fatto = almeno un pezzo al banco oppure vendite già registrate (a fine giornata il banco può essere vuoto)
- [x] Pulsante "Ripeti la prova" (o "Esegui la prova" per un evento attivato prima di questo step)
- [x] Corretto: `refreshCatalog(db, env)` non passava il database a `loadPosSnapshot`
- [x] Test (7): tutto ok, WooCommerce irraggiungibile, webhook disattivato riattivato, Brevo con chiave non valida / spento / configurato male, prodotti senza prezzo / a 0 € / giacenza negativa, date futura e passata, regola del carico fatto
- [x] Prova sui servizi veri in sola lettura (database in memoria): tutto ok in 2,6–2,8 s. Prova nel browser in locale (Playwright): scheda prima e dopo "Esegui la prova" (3,3 s dal clic all'esito), nessun errore in pagina
- [x] Worker: 1,72 MiB su 3 MiB
- [x] Commit e push

---

## Step 15 – Accesso con operatore e nuova pagina di accesso ✅

Deciso: **ognuno ha il suo nome utente e la sua password, scelti da lui** (Andrea, Gilda); la password in comune sparisce.

- [x] Utenti su D1 (tabella `users`, migrazione 0010): nome utente unico e sempre minuscolo, nome visualizzato, hash della password, password provvisoria sì/no, versione delle sessioni, creazione e ultimo accesso; mai password in chiaro, l'hash non esce dal repository degli utenti
  - [x] Hash PBKDF2-SHA256 (Web Crypto, nessuna dipendenza) con sale per utente, **25.000 iterazioni** (misurato: ~3,3 ms su Mac, dentro i 10 ms di CPU di Cloudflare); iterazioni salvate nell'hash, aumentabili in futuro. Confronto in tempo costante; nome utente inesistente → hash finto, stessi tempi
  - [x] Rallentamento dei tentativi per IP **e** per nome utente (login, sblocco, conferma con password attuale)
- [x] **Primo avvio**: senza utenti la pagina di accesso chiede la password comune (`APP_PASSWORD`, ora facoltativa) e apre una sessione di 30 minuti valida solo per "Crea il tuo account" (`/benvenuto`); creazione atomica (solo se non esiste nessun utente); poi la password comune non vale più
- [x] **Account dell'altro operatore** dalla pagina Account con password provvisoria; al primo accesso `/primo-accesso` obbliga a sceglierne una (e permette di cambiare nome utente); finché non lo fa, il resto della cassa è chiuso
- [x] **Il mio account** (`/account`, nome in alto a destra): nome visualizzato, nome utente e nuova password, sempre con la password attuale; cambiata la password, le altre sessioni dello stesso utente decadono (versione delle sessioni +1)
- [x] Regole: nome utente 3–30 caratteri (lettere, numeri, punto, trattino); password di almeno 8; errori sotto ogni campo
- [x] Password dimenticata: `npm run user:password -- <nome utente>` (anche `--create "Nome"` e `--local`) chiede due volte la password senza mostrarla e la scrive su D1 con `wrangler`; un test verifica che l'app accetti gli hash dello script. Istruzioni nel README
- Niente disattivazione o eliminazione degli utenti
- [x] Pagina di accesso rifatta (comune a primo avvio, primo accesso e blocco): nome utente e password, "mostra password", campi a 17 px (niente zoom su iPhone), il dispositivo ricorda l'ultimo nome utente
- [x] Sessione firmata v2 con utente e versione delle sessioni; il proxy controlla solo la firma, pagine (layout della cassa), API e azioni verificano l'utente su D1. Nome dell'operatore nell'intestazione, "Esci" per cambiare
- [x] Schermata di blocco: "Bloccata da …", si sblocca solo con la password di chi ha bloccato; "Entra con un altro account" per cambiare operatore (carrello intatto, è nel browser)
- [x] Le sessioni con la vecchia password comune non valgono più: dopo il deploy si passa dal primo avvio
- [x] Operatore registrato (migrazione 0010) per vendite, annullamenti, cambi di pagamento e spese; colonna "Operatore" nella pagina Vendite (con "annullata da … alle …" e "pagamento cambiato da …"), nome accanto alle spese
- [x] Test: sessione v2 (utente, blocco, primo avvio, token manomessi e del vecchio formato), password e regole, compatibilità con lo script, utenti (primo account una volta sola, nomi unici, provvisoria, cambio password), operatore sulle vendite
- [x] Prova completa nel browser in locale (Playwright): primo avvio con password comune sbagliata/giusta → creazione account → altro operatore (nome già usato rifiutato) → la password comune sparisce → primo accesso con provvisoria (resto della cassa chiuso) → blocco (API 423, la password dell'altro non sblocca) → cambio operatore → cambio password: questo dispositivo resta dentro, l'altro torna all'accesso (API 401); nessun errore in pagina. Utenti di prova poi tolti dal database locale
- [x] Worker: 1,75 MiB su 3 MiB
- [x] Commit e push

---

## Step 16 – App ottimizzata per il telefono ✅

Fatto prima delle vendite contemporanee (ordine cambiato su richiesta).

- [x] Dispositivi: telefoni moderni (riferimento iPhone 14, 390 px) per **tutte** le pagine; scelta fatta senza indicazioni diverse
- [x] Cassa sul telefono: griglia a tutta larghezza (2 colonne), ricerca a tutta larghezza, categorie su una riga che scorre; barra scura in basso con pezzi, "Carrello" e totale che apre il carrello **a tutto schermo** (scorre tutto: righe, cliente, pagamento, "Conferma vendita"); freccia per tornare ai prodotti; dopo "Nuova vendita" si torna alla griglia
- [x] Navigazione: sul telefono intestazione compatta (logo, stato della connessione, menu dell'operatore con Account, Blocca la cassa, Esci) e **barra delle sezioni in basso** con icone (Cassa, Carico, Vendite, Eventi); evento attivo in una riga sotto l'intestazione fino a 1024 px
- [x] Pagina Vendite: sul telefono una **scheda per vendita** (numero, ora, operatore, totale, pagamento, prodotti, cliente) con menu "⋯" a voci alte 44 px e conferma di annullamento a pulsanti larghi; azioni comuni a tabella e schede
- [x] Pagine Carico ed Eventi già su una colonna; nel Carico pulsanti −/+ e campo da 40 px, barra "Salva carico" sopra la barra delle sezioni
- [x] Campi a **16 px** sugli schermi touch (regola CSS fuori dai layer di Tailwind): iOS non ingrandisce la pagina; tastiere `decimal` per importi e `email` per il cliente (già presenti)
- [x] Aree di tocco di almeno 40–44 px nel carrello (−/+, sconto, cestino, contanti rapidi, contanti ricevuti, SumUp, metodo di pagamento); `viewport-fit=cover` e margini sicuri (`env(safe-area-inset-*)`) per intestazione, barra in basso e carrello; altezze delle barre in variabili CSS (`--header-h`, `--mobile-nav-h`)
- [x] Sul Mac nulla cambia: modifiche della cassa solo sotto 768 px (verificato a 1440 px)
- [x] Corretto durante le prove: menu dell'operatore in errore (in Base UI un'etichetta di menu deve stare in un gruppo); righe del carrello schiacciate a 0 px dal riquadro di pagamento
- [x] Prova nel browser con iPhone 14 simulato (Playwright): nessuna pagina più larga dello schermo (prima +374 px ovunque); vendita fino alla conferma con sconto 10%, email, contanti "Esatto" (fermata dalla modalità test: il prodotto di test non esiste più, vedi "Da verificare" nel TODO), carrello intatto; menu e conferma di annullamento delle schede; Blocca dal menu e sblocco; nessun errore in pagina
- [ ] Prova su telefono vero: spostata in "Da verificare" nel TODO
- [x] Worker: 1,76 MiB su 3 MiB
- [x] Commit e push

---

## Step 17 – Vendite contemporanee da più dispositivi 🆕 ✅

Soluzione scelta: **un'operazione alla volta**. Mentre un operatore registra una vendita (circa 3 s), l'altro non può confermare e vede un avviso.

- [x] **Blocco su D1** (tabella `locks`, migrazione 0011, `src/lib/stock-lock.ts`): preso con una sola istruzione atomica (`INSERT … ON CONFLICT DO UPDATE … WHERE scaduto … RETURNING`), con operatore, tipo di operazione e scadenza; liberato a fine operazione anche in caso di errore, e solo da chi lo tiene
- [x] **Scadenza automatica a 45 s** (non 30): più lunga del caso peggiore di una vendita con WooCommerce lento e nuovi tentativi, così il blocco non scade a metà
- [x] Il blocco si prende **prima** di rileggere giacenze e pezzi al banco: i valori scritti sono sempre aggiornati
- [x] **Avviso all'altro operatore** ("Gilda sta registrando una vendita…", "… annullando una vendita", "… salvando il carico", "… chiudendo l'evento", "La cassa sta registrando un ordine online"); nuovo tentativo automatico ogni secondo fino a 20 s (`retryWhileBusy`), poi errore con "Riprova"; il carrello non si tocca
- [x] Il blocco vale solo durante la scrittura: i carrelli si riempiono in parallelo
- [x] Stesso blocco per vendita, annullamento, carico, chiusura evento e ordini online: il webhook aspetta fino a 15 s, poi lascia l'ordine al recupero periodico; il recupero aspetta fino a 10 s e, se resta occupato, rinvia al giro dopo senza segnalarlo come errore
- [x] Se nel frattempo l'altro ha venduto gli ultimi pezzi, la vendita si ferma con il messaggio già esistente sui pezzi al banco
- [x] Test (9): blocco uno alla volta con chi/cosa, scadenza, nessun rilascio del blocco altrui, errore immediato con l'avviso, rilascio dopo un errore, attesa per gli ordini online; **due vendite simultanee dello stesso prodotto** (5→3 in giacenza, 3→1 al banco, ognuna rilegge dopo l'altra), seconda vendita fermata se l'altro ha preso gli ultimi pezzi, nessuna vendita registrata con le giacenze occupate
- [x] Prova nel browser (iPhone simulato): blocco occupato a nome di Gilda per 6 s → avviso in 0,1 s, la vendita riparte da sola appena libero, avviso poi sparito; nessun errore in pagina
- [x] Worker: 1,76 MiB su 3 MiB
- [x] Commit e push

---

## Step 18 – App installabile sul Mac (e sul telefono) ✅

La webapp si installa come un'app vera e propria: icona nel Dock e nel Launchpad, finestra propria senza barra degli indirizzi. È sempre la stessa webapp online: aggiornamenti automatici, nessun App Store, nessun service worker.

- [x] **Manifest** statico `public/manifest.webmanifest` (letta la documentazione di Next.js: il manifest come route sarebbe generato alla build, su Cloudflare un file statico è più sicuro): nome "Cerapersa – Cassa eventi", nome breve "Cassa", `start_url` e `scope` "/", `display: "standalone"`, colori crema del sito
- [x] **Icone** generate dal logo `src/app/icon.svg`: PNG 192 e 512 px (arrotondate), 512 px "maskable" a tutto campo con la lettera ridotta all'80% per la zona sicura, `apple-touch-icon` 180 px; collegate nei metadati (`manifest`, `appleWebApp` con titolo "Cassa", `icons.apple`)
- [x] Manifest e icone **senza login** (esclusi dal matcher di `src/proxy.ts`)
- [x] `theme_color` crema; titolo "Cassa" anche per la pagina principale (le altre avevano già il loro)
- [x] Link esterni: nell'app non ce ne sono
- [x] Verifica sul runtime Cloudflare (`wrangler dev` sulla build OpenNext): manifest e 4 icone 200 senza cookie con i tipi giusti, link nella pagina presenti; Chromium (`Page.getInstallabilityErrors`) non segnala nessun errore di installabilità
- [ ] Installazione vera sul Mac (Safari "Aggiungi al Dock", Chrome "Installa"): spostata in "Da verificare" nel TODO
- [x] Istruzioni nel README (Mac Safari/Chrome, iPhone, Android; cookie propri dell'app Safari)
- [x] Worker: 1,76 MiB su 3 MiB
- [x] Commit e push

---

## Step 19 – Esportazione Excel del mercatino (per Google Drive) ✅

Dalla pagina Vendite (evento attivo o riepilogo di un evento concluso) il pulsante **Scarica Excel** scarica un file `.xlsx` da trascinare su Drive: si apre come Google Fogli. Scelta dell'utente: file da scaricare, niente collegamento diretto all'account Google.

- [x] Tre fogli: **Riepilogo** (evento, data, luogo, stato, vendite valide e annullate, pezzi, incassato con contanti e SumUp, sconti, scontrino medio, spese, netto, data di esportazione), **Prodotti venduti** (pezzi e incasso, dal più venduto, con totale), **Vendite** (una riga per vendita dalla prima: data, ora italiana, operatore, pagamento, articoli, pezzi, subtotale, sconto, totale, valida/annullata, cliente, email). Le spese una per una non sono nel file (scelta dell'utente)
- [x] Stessi conti della pagina Vendite (`eventBalance`, `productsSold`); importi come numeri con formato euro, così si possono sommare nel foglio
- [x] File generato senza dipendenze (`src/lib/xlsx.ts`: XML + zip non compresso): Worker 1,79 MiB su 3 MiB
- [x] Route `GET /api/events/[id]/export` solo con sessione valida; nome file "Cerapersa - <evento> - <data>.xlsx"
- [x] Verifica: test sul contenuto e sullo zip (CRC); file di prova letto senza avvisi da openpyxl e `unzip -t`
- [ ] Prova del download vero dal browser e apertura in Google Fogli
- [x] Commit e push

---

## Step 20 – Omaggio nel carrello ✅

- [x] Pulsante **Omaggio** (icona regalo) accanto a "Sconto" in ogni riga del carrello: rende la riga gratuita (sconto 100%), di nuovo per toglierlo; testo fisso, lo stato si vede dal colore (niente spostamenti)
- [x] La giacenza WooCommerce e i pezzi al banco scendono come per una vendita normale (test: vendita da 0 € che scala entrambe)
- [x] Carrello di soli omaggi: metodo di pagamento non richiesto ("Solo omaggi: niente da incassare"), conferma "Omaggio, niente da incassare"; la vendita si registra come contanti a 0 €
- [x] "omaggio" al posto di "−100%" in carrello, in Vendite e nell'Excel ("(omaggio)" accanto all'articolo)
- [x] Riepilogo (pagina Vendite ed Excel): riga "Omaggi" con pezzi e valore, esclusi da "Sconti concessi"; le vendite di soli omaggi non abbassano lo scontrino medio
- [x] Worker: 1,79 MiB su 3 MiB
- [ ] Prova dal vivo in cassa
- [x] Commit e push

---

## Step 21 – Obiettivo: coprire le spese dell'evento ✅

- [x] In cassa, sopra i prodotti, barra "Coprire le spese": incassato su spese e quanto manca ("45,00 € su 80,00 € · mancano 35,00 €")
- [x] Superate le spese: "Spese coperte" in verde con il guadagno ("guadagno +15,50 €")
- [x] Senza spese registrate la barra non c'è
- [x] Incassato (vendite valide) e spese con una sola query su D1 (`getEventGoal`); arrivano con la pagina e con l'aggiornamento periodico della cassa (ogni 30 s, dopo ogni vendita e al ritorno sulla finestra)
- [x] Test su calcolo della copertura e query (annullate e altri eventi esclusi)
- [x] Worker: 1,82 MiB su 3 MiB
- [ ] Prova dal vivo in cassa
- [x] Commit e push

---

## Step 22 – Numeri delle vendite per mercatino ✅

Prima il numero mostrato era il contatore unico dell'app: in un mercatino nuovo la prima vendita poteva essere la n. 4 (numeri usati da altri eventi o da eventi eliminati).

- [x] Numero mostrato progressivo **per evento** (1, 2, 3…), calcolato nelle query (`event_number` in `sales-repo.ts`): niente migrazione, il contatore unico `number` resta interno (ordinamento e protezione dai doppioni)
- [x] Usato in conferma della vendita in cassa, pagina Vendite (elenco, annullamento, cambio pagamento), Excel, messaggi d'errore e registro di sistema (Brevo: "vendita n. 2 di <evento>")
- [x] Le vendite annullate tengono il loro numero; il numero non cambia perché le vendite si eliminano solo con l'intero evento
- [x] Test: due mercatini, ciascuno riparte da 1; vendita ripetuta con lo stesso numero
- [x] Commit e push

---

## Step 23 – Benzina calcolata dai km ✅

La spesa "Benzina" si inserisce scrivendo i km del mercatino, andata e ritorno in un solo numero. L'app propone l'importo.

- [x] Tariffa indicativa **0,11 €/km** (`FUEL_CENTS_PER_KM` in `expenses-repo.ts`): media tra VW Taigo 1.0 TSI e Peugeot 2008 1.2 PureTech, circa 6 l/100 km reali con benzina a circa 1,80 €/l. È la sola quota carburante: le tabelle ACI complete includono anche ammortamento, assicurazione e manutenzione. Basta una stima, non il dato esatto
- [x] Toccando "Benzina", al posto della descrizione compare il campo **Km andata e ritorno**. L'importo si compila da solo, arrotondato all'euro e mai sotto 1 €, e resta modificabile. Un secondo tocco su "Benzina" torna alla descrizione libera
- [x] La spesa si salva come "Benzina (120 km)", così i km restano anche nell'Excel
- [x] Nessuno spostamento di layout: il campo km prende il posto della descrizione e la stima sta nella riga riservata agli errori (verificato a 390 px e 1440 px)
- [x] Test: lettura dei km, stima e descrizione
- [x] Commit e push

---

## Step 24 – Prodotti solo per l'evento nel carico ✅

Per caricare oggetti portati solo a un mercatino e non venduti online, senza crearli su WooCommerce.

- [x] Tabella `event_products` su D1 (migrazione 0013): evento, nome, categoria, prezzo IVA inclusa, chi l'ha creato. Valgono solo per l'evento in cui si creano
- [x] In cassa hanno **id negativo** (−id della riga): carrello, vendite, annullamenti, Excel e pezzi al banco (`event_stock`) funzionano come per gli altri prodotti. Non vengono mai letti né scritti su WooCommerce, anche in modalità test (l'allowlist vale solo per gli id WooCommerce)
- [x] La categoria si sceglie tra quelle presenti oppure se ne scrive una nuova. Se il nome coincide con una categoria WooCommerce, il prodotto finisce in quel gruppo, nel carico e in cassa
- [x] Carico: "Aggiungi prodotto in …" sotto ogni categoria e "Prodotto per l'evento" in alto. La finestra sovrapposta (niente spostamenti di layout) chiede categoria, nome, prezzo e pezzi al banco, e salva subito. Con modifiche al carico non salvate i pulsanti sono spenti
- [x] Nella riga, "Solo per questo evento · prezzo". La matita apre la modifica di nome, categoria e prezzo ed elimina il prodotto solo se non compare in nessuna vendita. I pezzi si cambiano come per gli altri prodotti e sono sempre contati (mai "sempre vendibile")
- [x] Stesse regole del carico: blocco delle giacenze (`withStockLock`) e, dalla prima vendita, solo dopo "Sblocca carico" (controllo anche sul server)
- [x] Test: id e categoria in cassa, validazione del modulo, creazione/modifica/eliminazione, carico con pezzi obbligatori, vendita e annullamento senza chiamate a WooCommerce, vendita mista, prodotto finito al banco
- [x] Commit e push

---

## Step 25 – Statistiche dei mercatini ✅

Una pagina con i dati di tutti i mercatini, per vedere com'è andata negli anni.

- [x] Voce di menu **Statistiche** (`/statistiche`), ultima e sempre attiva, anche senza evento attivo. Sul telefono la barra in basso ha 5 voci
- [x] In cima il **totale complessivo**: lordo (mercatini in cassa più archivio) e netto con le spese escluse (solo mercatini in cassa)
- [x] Per ogni anno, dal più recente: lordo e netto, poi i mercatini dell'anno con data, numero di vendite, lordo, netto e link al riepilogo in Vendite. L'evento attivo ha l'etichetta "in corso"
- [x] Stesse definizioni del riepilogo evento (`totalsByEvent`): lordo = vendite valide dopo gli sconti, netto = lordo − spese. Contano gli eventi conclusi (anche quelli recuperati dalle vendite delle versioni precedenti) e quello attivo; quelli in programma no. L'anno è quello della data dell'evento
- [x] **Archivio di prima dell'app** (tabella `archive_totals`, migrazione 0014): lordo per anno con una nota facoltativa. Si somma al lordo dell'anno nella riga "Archivio (prima dell'app)", con il netto "—", e un asterisco avvisa che il netto non lo comprende. Le cifre stanno solo su D1 (repository pubblico)
- [x] Calcolo in `src/lib/stats.ts` (`buildStats`) su tre letture leggere di D1 (eventi, totali per evento, archivio)
- [x] Test: totali per anno e complessivi, ordine, eventi in programma esclusi, archivio solo nel lordo (anche in anni senza mercatini in cassa), validazione, un valore per anno
- [x] Commit e push

---

## Step 26 – Numero di mercatini nelle Statistiche ✅

- [x] Archivio con il numero di mercatini fatti nell'anno prima dell'app (colonna `events_count`, migrazione 0015; facoltativo, campo "Mercatini" nel modulo)
- [x] Statistiche: numero di mercatini per anno accanto all'anno (in cassa più d'archivio), nella riga dell'archivio e nel totale complessivo ("N mercatini (X in cassa, Y d'archivio)")
- [x] Come per gli incassi, i numeri veri stanno solo su D1; i mercatini registrati in cassa si contano da soli
- [x] Test aggiornati (conteggio per anno e complessivo, validazione, salvataggio)
- [x] Commit e push

---

## Step 27 – Archivio senza modulo nella pagina ✅

- [x] Tolto dalla pagina Statistiche il modulo per inserire, correggere ed eliminare l'archivio (con le sue azioni server e la validazione): i valori si inseriscono direttamente su D1, tabella `archive_totals`
- [x] La visualizzazione resta com'era: riga "Archivio (prima dell'app)" negli anni, lordo e mercatini nei totali, netto senza archivio
- [x] Commit e push

---

## Step 28 – Statistiche con negozio online, voci d'archivio e grafici ✅

- [x] **Negozio online** nelle Statistiche: per ogni anno dal 2024 le vendite nette di WooCommerce (`reports/sales`, `net_sales`: dopo sconti e rimborsi, senza spedizioni) e il numero di ordini, nella riga "Negozio online". Una chiamata a WooCommerce per anno, con la copia su D1 (tabella `online_sales_years`) **rinnovata ogni settimana** dopo la risposta. Se manca un anno e WooCommerce non risponde, la pagina mostra quello che ha e un avviso
- [x] **Archivio a voci** (tabella `archive_entries`, migrazione 0016, che prende i dati di `archive_totals` e la sostituisce): più voci per anno, per esempio "Mercatini prima dell'app" e "Conto vendita", ognuna con lordo, mercatini compresi e nota. Si inseriscono direttamente su D1
- [x] Lordo dell'anno e complessivo = mercatini in cassa + archivio + negozio online. Il netto riguarda solo i mercatini in cassa: "—" negli anni (e nel totale) senza mercatini in cassa
- [x] **Grafici** nella colonna destra, che dal Mac in su occupa tutto lo spazio rimasto (sul telefono tra i totali e gli anni): "Lordo per anno" a colonne impilate per provenienza (mercatini in cassa, archivio e conti vendita, negozio online) e "Mercatini per anno". In HTML, senza librerie; suggerimento al passaggio con il dettaglio. Colori verificati con il validatore della palette (contrasto, daltonismo)
- [x] Verificato con screenshot a 390, 1024, 1440 e 1920 px
- [x] Test: totali con archivio e negozio online, voci multiple per anno, lettura del report WooCommerce, copia settimanale, WooCommerce irraggiungibile
- [x] Commit e push

---

## Step 29 – Ordini del negozio online e avviso di aggiornamento ✅

- [x] Il negozio online si calcola dall'**elenco degli ordini** (non più da `reports/sales`): ordini in lavorazione, completati, in sospeso e rimborsati; per ciascuno totale − spedizione − tasse − rimborsi. La somma coincide con le vendite nette di WooCommerce (verificato anno per anno sul negozio vero)
- [x] Copia su D1 nella tabella `online_shop_orders` (migrazione 0017; il nome `online_orders` è già degli ordini gestiti durante gli eventi). La migrazione svuota i totali salvati prima, così al primo accesso si rileggono con gli ordini
- [x] La pagina non aspetta più WooCommerce: mostra la copia e, se manca o ha più di una settimana, la rinnova dal browser con l'avviso **"Recupero gli ordini da WooCommerce"** (tempo trascorso e stima) e una riga di stato ("aggiornato il … · si aggiorna da solo ogni settimana") con **Aggiorna ora**. Se WooCommerce non risponde: messaggio, "Riprova" e voce nel registro
- [x] Riga "Negozio online" a **tendina**: elenco degli ordini dell'anno, dal più recente, con numero, cliente, data, stato se non completato, spedizione o rimborso e totale pagato
- [x] Test: netto dell'ordine, filtro sugli stati, copia per anno (gli ordini spariti escono), quando serve il rinnovo
- [x] Commit e push

---

## Step 30 – Totale effettivo degli ordini online ✅

- [x] Nella tendina del negozio online ogni ordine mostra a destra il **totale effettivo**: pagato dal cliente meno spedizione ed eventuali rimborsi; sotto il dettaglio (pagato, sconto già tolto, spedizione, rimborsi) e il metodo di pagamento. La riga dell'anno è la somma, come prima
- [x] Lo sconto è già escluso dal totale di WooCommerce: si mostra solo per chiarezza. Le commissioni di pagamento restano dentro il totale (scelta di Andrea)
- [x] Migrazione 0018: colonne `discount_cents` e `payment_method` in `online_shop_orders`; svuota i totali salvati così al primo accesso gli ordini si rileggono
- [x] Test: sconto e metodo di pagamento letti dall'ordine, totale effettivo
- [x] Commit e push

---

## Step 31 – Costi di produzione e prezzi consigliati ✅

Nuova sezione **Costi** per capire quanto rende ogni tipo di prodotto (candela, spray, palo santo) e a che prezzo conviene venderlo. Solo costi e prezzi: nessun collegamento alle vendite, nessuna scrittura su WooCommerce.

- [x] Migrazione 0019: tabelle `cost_items` (voci: nome, unità g/ml/pz/stick, quantità e prezzo della confezione IVA inclusa, fornitore, link, nota, data e operatore della modifica), `cost_products` (prodotto, prezzo di vendita), `cost_recipe_lines` (ricetta: voce + quantità), `cost_settings` (regime per gli avvisi, coefficiente, imposta, contributi, margine minimo 60%)
- [x] Calcoli in `src/lib/costs.ts`: costo di ogni riga e del prodotto, tasse e contributi stimati in forfettario (reddito = prezzo × coefficiente, contributi dedotti prima dell'imposta; niente IVA: i costi restano IVA inclusa), guadagno e margine "oggi" e "in forfettario", prezzo consigliato (a passi di 50 centesimi) quando il margine è sotto il minimo, voce che pesa di più
- [x] Pagina `/costi` nel menu dopo Statistiche (anche senza evento attivo; sul telefono la barra ha 6 voci): una scheda per prodotto con costo voce per voce, guadagno oggi e in forfettario, avviso col prezzo consigliato; elenco delle voci di costo con costo al kg/L/pezzo, fornitore e link; impostazioni di tasse e avvisi
- [x] Modifiche dall'app: prezzo e ricetta dei prodotti (quantità, togli, aggiungi voce), voci di costo (nuove, modificate, eliminate solo se non usate), impostazioni. Ogni modifica salva data e operatore
- [x] Dati iniziali da `costi-produzione.json` (in `.gitignore`: dati veri) con `npm run costs:import` (`--local` per lo sviluppo); non sovrascrive voci e prodotti già presenti. Nel JSON aggiunti il palo santo (1 kg ≈ 120 stick a 37,97 €, pacchetto da 3 stick a 5 €) e l'alcool Girelli (bioetanolo 96°, 12 L a 58,56 €); corretto il prezzo del cartone di bottiglie (66,78 € + IVA = 81,47 €) e la sezione sulla partita IVA
- [x] Test: costi, tasse, margine, prezzo consigliato, validazione dei moduli, lettura e modifica su D1
- [x] Verificato con screenshot a 390 e 1440 px; avviso provato passando al forfettario (spray sotto il 60%, consigliati 15,50 €)
- [x] Commit e push

---

## Step 32 – Nuovi prodotti, prezzo consigliato e prezzo minimo in promozione ✅

- [x] **Prezzo consigliato sempre visibile** per ogni prodotto: margine del 70% nel regime scelto, arrotondato ai 50 centesimi. Stato del prezzo attuale: giusto (margine ≥ 70%), un po' basso (tra 50% e 70%), troppo basso (sotto il 50%)
- [x] **Prezzo minimo in promozione**: il più basso con margine del 50% (arrotondato in su ai 50 centesimi) e lo sconto massimo rispetto al prezzo attuale
- [x] Migrazione 0020: `min_margin_pct` diventa `target_margin_pct` (70%) e si aggiunge `promo_margin_pct` (50%)
- [x] Pulsante **Nuovo prodotto** nella pagina Costi: nome, descrizione, prezzo e ricetta con le voci già presenti. Sui prodotti esistenti si cambiano anche nome e descrizione e si può eliminare il prodotto (con conferma)
- [x] **Tasse e margini** in una sezione chiusa in fondo alla pagina, che si apre al clic, con una riga di riepilogo
- [x] **Voci di costo** senza le descrizioni lunghe (la nota resta nel modulo di modifica)
- [x] Test: prezzo consigliato, prezzo minimo e sconto massimo, stato del prezzo, creazione ed eliminazione del prodotto
- [x] Verificato con screenshot a 390 e 1440 px; prodotto di prova creato ed eliminato dall'interfaccia
- [x] Commit e push

---

## Step 33 – Vendita diretta in cassa ✅

Vendite fuori da mercatini e sito (amici, consegne a mano): si fanno in cassa **solo a mercatino spento**, con i prodotti veri, e scalano la giacenza di WooCommerce.

- [x] Migrazione 0021: tabella `sales` ricostruita (stessi dati e numeri) con `payment` che accetta anche `paypal` e la nuova colonna `channel` (`mercatino` | `diretta`)
- [x] **Cassa senza evento attivo** in modalità "Vendita diretta": voce del menu sempre attiva; prodotti con la giacenza totale di WooCommerce (niente pezzi al banco), quelli senza giacenza sempre vendibili; con un evento attivo la cassa resta com'è
- [x] **Prodotto personalizzato** (solo in vendita diretta): nome e prezzo liberi, nessuna giacenza scalata, per i prodotti appena fatti che non sono in magazzino né sul sito
- [x] Pagamento **contanti, SumUp o PayPal**, senza conferma da spuntare; al mercatino restano contanti e SumUp (con la conferma di SumUp)
- [x] **Data della vendita** facoltativa (oggi di base, si può scegliere un giorno passato fino a un anno fa)
- [x] Sul server: vendita diretta rifiutata se nel frattempo è stato attivato un evento; giacenza scritta sotto `withStockLock`; su Brevo l'evento del contatto è "Vendita diretta"
- [x] **Statistiche**: riga "Vendite dirette" per anno (lordo e numero di vendite) nel lordo dell'anno e nel grafico; le vendite dirette non diventano eventi né mercatini
- [x] Test: piano della vendita diretta, prodotto personalizzato, validazione (pagamento, data, evento attivo), migrazione con i dati esistenti, statistiche
- [x] Verificato con screenshot a 390 e 1440 px (senza confermare vendite: niente scritture su WooCommerce)
- [x] Commit e push

---

## Step 34 – Elenco e annullamento delle vendite dirette ✅

- [x] Pagina **Vendite** attiva anche senza evento: elenco delle vendite dirette dell'anno (scelta dell'anno), totali per pagamento, prodotti venduti, cambio del pagamento (contanti, SumUp, PayPal)
- [x] **Annullamento** di una vendita diretta, anche senza evento attivo: la giacenza torna su WooCommerce (sotto `withStockLock`); le righe dei prodotti personalizzati non toccano giacenze
- [x] Test: elenco per anno, annullamento, cambio pagamento, vendite del mercatino annullabili solo con il loro evento attivo
- [x] Verificato con screenshot a 390 e 1440 px (dati di prova nel database locale, poi tolti)
- [x] Commit e push

---

## Step 35 – Vendite dirette dalle Statistiche e carrello in due passaggi ✅

- [x] La pagina **Vendite** torna solo per i mercatini: senza evento attivo è spenta nel menu e rimanda a Eventi
- [x] **Statistiche**: la riga "Vendite dirette" di ogni anno si apre a tendina sull'elenco delle vendite; dai tre puntini si **elimina** una vendita (annullamento: i pezzi tornano in giacenza, la vendita sparisce dagli elenchi). Niente modifiche: per cambiarla si elimina e si rifà in cassa
- [x] **Carrello in due passaggi**: prima solo i prodotti (tutto lo spazio per le righe) e "Vai al pagamento"; poi totale, cliente (campi sempre aperti), data della vendita diretta, pagamento e "Conferma vendita". Un prodotto aggiunto durante il pagamento riporta alle righe
- [x] Test: vendite dirette valide per anno, l'eliminata sparisce dall'elenco
- [x] Verificato con screenshot a 390 e 1440 px (vendita di prova con prodotto personalizzato nel database locale, poi tolta)
- [x] Commit e push

## Step 36 – Vendite dirette con pagamento in futuro ✅

- [x] Carrello della vendita diretta: spunta **"Il cliente pagherà più avanti"**; il metodo resta da scegliere (quello previsto), niente contanti ricevuti né resto. Al posto del riquadro dell'incasso: "Da incassare più avanti con …"
- [x] D1 (`0022_sales_pay_later.sql`): `pay_later`, `paid_at`, `paid_by`. La giacenza scende già alla vendita (la merce è consegnata); il lordo delle statistiche la conta subito
- [x] **Statistiche**: avviso in cima con le vendite dirette in attesa (cliente, giorno, importo, totale); nella tendina "Vendite dirette" etichetta "in attesa di pagamento", tendina già aperta e pulsante **"Pagamento ottenuto"** con scelta del metodo ricevuto. Vale una volta sola (controllo sul server)
- [x] Test: vendita in attesa e conferma una volta sola, vendita normale non confermabile, spunta solo nelle vendite dirette, blocco del carrello
- [x] Verificato con screenshot a 390 e 1440 px (vendita di prova nel database locale, poi tolta)
- [x] Commit e push

---

## Step 37 – Spazi fra gli elementi più ariosi e coerenti ✅

- [x] Scala di spazi fissa in `src/components/layout/page.tsx`: fra sezioni 24 px sul telefono e 32 px dal tablet; titolo di sezione → contenuto 12 px; schede 16 px (20 px dal tablet); righe degli elenchi almeno `py-2.5`; testo che va insieme 2–6 px
- [x] Componenti comuni `Page`, `PageHeader` e `Section` usati in Eventi, Carico, Vendite evento, Statistiche, Costi, Registro e Account
- [x] Riquadri, avvisi e righe allargati dove erano stretti: tendine delle Statistiche (vendite dirette e ordini online), riepilogo e schede delle vendite, prova generale, operatori, messaggi di errore
- [x] La Cassa (griglia e carrello) e le pagine di accesso restano com'erano
- [x] Testo di "Prepara il mercatino" aggiornato al nuovo menu; data del riepilogo di nuovo con la maiuscola
- [x] Verificato con screenshot a 390 e 1440 px di tutte le pagine (dati di prova nel database locale, poi tolti)
- [x] Commit e push

---

## Step 39 – Prenotazioni (solo a mercatino spento) ✅

- [x] D1: tabella `reservations` (migrazione 0023) con righe in JSON, stato `open`/`picked_up`/`cancelled`, operatori e vendita collegata; piani di giacenza salvati prima di scrivere (creazione, modifica, annullamento): un nuovo tentativo completa senza scalare due volte
- [x] **Creazione dalla Cassa**: nel carrello della vendita diretta "Prenota per un cliente" (non con prodotti personalizzati); nome obbligatorio, giorno di ritiro e nota facoltativi; dentro `withStockLock` (operazione "prenotazione")
- [x] **Modifica**: "Modifica" riapre la prenotazione nel carrello (i suoi pezzi contano come disponibili); al salvataggio si scala o si rimette solo la differenza, con messaggio chiaro se la giacenza non basta
- [x] **Ritiro**: "Ritirata: vai al pagamento" la porta nel carrello con i pezzi bloccati; diventa una vendita diretta (anche "pagherà più avanti") senza riscrivere la giacenza; annullando poi la vendita i pezzi tornano
- [x] **Annullamento**: con conferma, i pezzi tornano in giacenza, anche a mercatino attivo
- [x] **Dove si vede**: Cassa → Prenotazioni (cliente, prodotti, totale, ritiro, nota); pallino rosso quando un giorno di ritiro è passato (anche sulla sezione Cassa); in cassa "N prenotati" sulle schede
- [x] Il Carico non le considera (usa la giacenza effettiva)
- [x] Test: creazione, modifica in più e in meno, ritiro senza doppio scalamento, ritiro con carrello diverso o ripetuto, annullamento, rifiuto con evento attivo, nuovi tentativi dopo errori di WooCommerce
- [x] Verificato con screenshot a 390 e 1440 px (prenotazione inserita solo nel database locale, nessuna scrittura su WooCommerce; poi tolta)
- [x] Worker: 1,87 MiB su 3 MiB
- [x] Commit e push

---

## Step 40 – Statistiche più chiare ✅

Richiesta di Andrea: il totale di tutti gli anni non serve, né il netto complessivo; meglio i totali per anno, senza metterli in evidenza; grafici più curati.

- [x] Tolte le schede "Lordo complessivo" e "Netto complessivo (spese escluse)" (e `overall` dalle statistiche): la pagina parte dai grafici e dagli anni
- [x] Sotto ogni anno una riga piccola: **media per mercatino** (lordo dei soli mercatini, in cassa e voci d'archivio con mercatini, diviso i mercatini; conti vendita, vendite dirette e online esclusi) e **variazione sull'anno prima** ("finora" per l'anno in corso)
- [x] Grafico "Lordo per anno": colonne di 24 px con l'estremità arrotondata, 2 px di bianco fra i pezzi, griglia a linea continua sottile, tacche "tonde" con il punto delle migliaia (compatte da 10.000 € in su); nel riquadro al passaggio la quota di ogni fonte in percentuale
- [x] "Mercatini per anno" diventa **"Media per mercatino"** (un solo asse, niente doppia scala): colonne della media, numero di mercatini sotto l'anno, dettagli nel riquadro
- [x] Colori delle fonti invariati: quelli della palette del marchio sono troppo spenti e non passano il validatore (croma); i quattro attuali sì
- [x] Intestazione dell'anno su telefono sempre su più righe (prima andava a capo in modo diverso da un anno all'altro)
- [x] Test: media per mercatino (conto vendita e vendite dirette esclusi) e variazione sull'anno prima
- [x] Verificato con screenshot a 390 e 1440 px
- [x] Worker: 1,87 MiB su 3 MiB
- [x] Commit e push

## Step 41 – Mercatini d'archivio dettagliati, prodotti e categorie ✅

Andrea ha i fogli Excel di ogni mercatino 2024–2026 (vendite per cliente, prodotti scritti a mano, spese solo dal 2026): al posto della riga unica "Mercatini prima dell'app" ogni mercatino d'archivio diventa una riga, con i pezzi venduti per prodotto. I file restano fuori dal repository.

- [x] D1 (migrazione 0024): `archive_markets` (anno, nome, lordo, spese facoltative) e `archive_market_items` (prodotto, categoria, pezzi); in `archive_entries` restano solo le voci senza mercatini (es. conto vendita)
- [x] Importazione una tantum fuori dal repository: subtotali saltati, quantità dalle note, nomi ricondotti a quelli attuali (rinomine confermate dagli id dei prodotti negli ordini WooCommerce), pezzi senza nome esclusi
- [x] Decorazioni (palline, sfere) escluse da pezzi e totali; Factory Market 2024 senza file: 250 € di lordo, nessun prodotto
- [x] Solo l'anno per i mercatini d'archivio (nessuna data)
- [x] Categorie: Candele, Spray, Altro (Palo Santo 3pz in Altro); in cassa e online dalla categoria WooCommerce; per i prodotti eliminati dal nome (African Tonka, Amber Bloom, Caramel Coffee: candele)
- [x] Ordini online: si salvano anche i prodotti (`items`), riletti alla prima apertura
- [x] Statistiche: mercatini d'archivio elencati nell'anno; netto dell'anno anche con le spese dei mercatini d'archivio
- [x] Grafici in una fila (lordo per anno, media per mercatino, vendite per categoria), più alti, colonne di 40 px, colori terrosi validati; tabella "Prodotti venduti" con tutti i prodotti, filtri anno (di partenza quello in corso) e categoria (di partenza Candele), ordinamento
- [x] Test, screenshot a 390 e 1440 px, worker
- [x] In produzione, con l'ok di Andrea: migrazione 0024, commit e push, importazione dei mercatini
- [x] Commit e push

**Fatto quando**: le Statistiche mostrano i mercatini d'archivio uno per uno, i grafici e la tabella dei prodotti, con i dati importati in produzione.

---

## Step 42 – Formule e ordini materie prime ✅

Nuova pagina **Produzione** sotto Statistiche: materie prime con giacenza e link, formule, quanto si può produrre, registrazione della produzione e lista della spesa stampabile. Diventa la fonte dei dati da cui Margini (ex Costi, `/costi` rimanda lì) ricava i costi (medie per categoria). Design: `docs/superpowers/specs/2026-12-09-produzione-materie-prime-design.md` (tolto con lo Step 53, resta nella cronologia git).

- [x] Design concordato con Andrea e spec scritta
- [x] Spec rivista da Andrea
- [x] Piano di implementazione
- [x] Migrazione 0025, logica, repository, pagina, adeguamento di Costi (rinominata Margini), pagina stampabile
- [x] Arrotondamento per eccesso, "Usato per altro", fragranza unica per candele e spray, palo santo a stick
- [x] Pagina rifatta più semplice: Cosa posso produrre (schede con cosa blocca, "Ho prodotto…"), Da ordinare (griglia prodotti × fragranze, lista della spesa, PDF), Giacenze (campo che si salva da solo), Formule e Storico chiusi in fondo, guida finché le giacenze sono a zero
- [x] Test, verifiche e screenshot a 390 e 1440 px, worker
- [x] Categorie delle materie prime: Fragranze, Packaging, Accessori, Altro (scelta di Andrea)
- [x] In produzione, con l'ok di Andrea: migrazione 0025 (le formule online erano già quelle giuste, nessuna importazione), commit e push

**Fatto quando**: inserite una volta le giacenze, ogni produzione le scala da sola; la pagina mostra per ogni formula e fragranza i pezzi realizzabili con il collo di bottiglia; da un piano di produzione si ottiene una lista della spesa stampabile per fornitore in confezioni acquistabili; Margini ricava i costi da queste materie prime.

---

## Step 43 – Produzione rifatta, archivio Fragranze e Margini a mano ✅

Sostituisce il design dei "formati d'acquisto" annotato il 2026-12-10, che non si fa più. Design completo: `docs/superpowers/specs/2026-12-11-produzione-fragranze-margini-design.md` (tolto con lo Step 53, resta nella cronologia git).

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
- [x] Online: controllo dei nomi doppi e delle righe su fragranze precise (vuoti), merge su `main`, migrazione 0026 (34 fragranze: le altre Andrea le aveva già tolte), push
- [x] Revisione finale del ramo: nessun problema importante; piccole cose rimandate (unità della voce Fragranza modificabile, riga del piano con fragranza eliminata poco chiara, errori grezzi su richieste malformate)

**Fatto quando**: Margini calcola dai costi scritti a mano e dalle formule; l'archivio Fragranze ha giacenza e uso; in Produzione il calcolatore aggiunge al piano salvato e il riepilogo dice quanta fragranza manca e quanto serve del resto; i consigli mostrano cosa fare con le fragranze in casa e i fondi da finire.

---

## Step 44 – Magazzino unico, Produzione candele e spray, Lista della spesa ✅

Sostituisce lo Step 43 (Andrea non è convinto). Design: `docs/superpowers/specs/2026-12-11-magazzino-produzione-design.md` (tolto con lo Step 53, resta nella cronologia git).

**In breve (concordato con Andrea il 2026-12-11)**

- Via Margini; la sezione Statistiche diventa "Magazzino e dati": Statistiche, Magazzino, Produzione candele, Produzione spray, Lista della spesa.
- Magazzino unico senza prezzi (Ingredienti, Accessori, Fragranze), unità g/ml/pz, uso candele/spray/entrambi; giacenza in sola lettura con "Arrivati" e "Correggi".
- Produzione candele e spray: calcolatore, cosa puoi realizzare (con la materia che limita), formula modificabile.
- Lista della spesa: produzione unica divisa in Candele e Spray, "Prodotta" riga per riga che scala il magazzino o si blocca se manca qualcosa; da comprare con serve · hai · manca.

### Da fare

- [x] Design concordato con Andrea e spec scritta
- [x] Spec rivista da Andrea (stick di palo santo tolti anche dal magazzino)
- [x] Piano di implementazione (`docs/superpowers/plans/2026-12-11-magazzino-produzione.md` (tolto con lo Step 53, resta nella cronologia git))
- [x] Ramo separato: migrazione 0027, logica, repository, pagine, menu, rimandi, test
- [x] Verifiche e prova in anteprima a 390 e 1440 px (worker 1,90 MiB su 3)
- [x] Online: controlli in sola lettura, merge su `main`, migrazione, push (2026-12-11: 34 fragranze, 8 voci, formule candela e spray copiate)
- [x] Revisione finale: corretti fragranze sempre in grammi e "1.000" rifiutato; piccole migliorie rimandate

**Fatto quando**: il magazzino mostra tutte le materie con giacenza, arrivi e correzioni; le due produzioni calcolano il fabbisogno e cosa si può realizzare; la Lista della spesa mostra la produzione con serve · hai · manca e "Prodotta" scala il magazzino.

---

## Step 45 – Magazzino solo da computer, pagine sempre aggiornate ✅

Richiesta di Andrea del 2026-12-11, dopo lo Step 44.

- [x] Sul telefono la sezione "Magazzino e dati" diventa "Statistiche", senza la riga delle sottovoci; Magazzino, Produzione candele e spray e Lista della spesa mostrano "Apri questa pagina dal computer" con il link alle Statistiche (la stampa resta completa)
- [x] Magazzino, produzioni e lista si aggiornano da sole quando si torna sulla finestra (app del Dock, un'altra finestra o modifiche dal telefono), senza ricaricare
- [x] Prova in anteprima: due finestre (formula cambiata nell'altra, prima vecchia → ora aggiornata), calcolatore, Prodotta, stampa, rimandi, telefono a 390 px; worker 1,90 MiB

**Fatto quando**: dal telefono si vedono solo le Statistiche; dal computer le pagine del magazzino mostrano sempre i dati attuali senza ricaricare.

---

## Step 46 – Prenotati visibili nel Carico ✅

Richiesta di Andrea del 2026-12-11: Vaniglia risultava 1 nel Carico ma l'unico pezzo era prenotato. Causa: la giacenza su WooCommerce era stata rialzata da 1 a 2 fuori dalla cassa l'8 dicembre, prima della prenotazione; corretta a 0 su WooCommerce con l'ok di Andrea.

- [x] Nel Carico, sotto il nome del prodotto: "N prenotati · già tolti dal totale" (prenotazioni aperte), su computer e telefono
- [x] Prova in anteprima con evento e prenotazione temporanei nel D1 locale (poi tolti); worker 1,90 MiB

**Fatto quando**: un prodotto con pezzi prenotati lo dice nel Carico, così un totale che non torna si nota subito.
---

## Step 47 – Categoria dei prodotti senza WooCommerce nelle statistiche ✅

Richiesta di Andrea del 2026-12-13: "Cedro e Quercia" compariva in "Altro" nelle statistiche, ma è una candela. Causa: era un prodotto personalizzato della vendita diretta (#3 dell'8 dicembre), senza categoria; le statistiche mettevano in "Altro" tutti i prodotti con id negativo, anche quelli creati per un evento con la loro categoria.

- [x] Statistiche: i prodotti creati per l'evento usano la loro categoria (es. "Home Spray" → Spray); "Cedro e Quercia" già venduto passa in Candele
- [x] Cassa: aggiungendo un prodotto personalizzato si sceglie il tipo (Candela, Spray, Altro), obbligatorio; si vede nella riga del carrello e si salva sulla riga della vendita (migrazione 0028)
- [x] Prova in anteprima su computer e telefono, senza vendite; worker 1,90 MiB

**Fatto quando**: ogni prodotto venduto, anche fuori da WooCommerce, finisce nella categoria giusta delle statistiche.
---

## Step 48 – Produzione: numeri chiari e calcolatore vuoto ✅

Richiesta di Andrea del 2026-12-13: "limita: la fragranza" accanto a Pop Corn (240 g) sembrava dire che la fragranza mancava, mentre voleva dire che è la prima a finire.

- [x] "Cosa puoi realizzare": per ogni fragranza i pezzi in evidenza (es. "16 candele"); la materia è indicata solo se finisce prima della fragranza ("finisce prima: …") o se manca del tutto ("manca: …")
- [x] Calcolatore: il campo Pezzi parte vuoto (prima 6)
- [x] Prova in anteprima; worker 1,90 MiB

**Fatto quando**: si legge subito quanti pezzi si possono fare, senza scritte ambigue.
---

## Step 49 – Netto dei mercatini d'archivio senza spese ✅

Richiesta di Andrea del 2026-12-13: nelle statistiche i mercatini d'archivio senza spese annotate avevano il netto vuoto.

- [x] Solo mercatini d'archivio senza spese annotate: spese stimate 80 € (iscrizione 50 €, benzina 15 €, pranzo 15 €), netto = lordo − 80 €, scritto "spese stimate 80,00 €"; il netto dell'anno li comprende
- [x] Mercatini in cassa, d'archivio con le spese, vendite dirette, conti vendita e negozio online invariati
- [x] Prova in anteprima (17 mercatini d'archivio con la stima); worker 1,90 MiB

**Fatto quando**: ogni mercatino d'archivio ha un netto.
---

## Step 50 – Netto di vendite dirette, conti vendita e negozio online ✅

Richiesta di Andrea del 2026-12-13: vendite dirette, conti vendita e negozio online non hanno spese, quindi il loro netto è sempre il lordo.

- [x] Nella tabella dell'anno il netto di queste voci è il lordo (prima "—") e conta nel netto dell'anno; tolto l'asterisco "netto parziale"
- [x] Mercatini (in cassa e d'archivio) invariati
- [x] Prova in anteprima; worker 1,90 MiB

**Fatto quando**: ogni riga delle statistiche ha un netto e il netto dell'anno le comprende tutte.
---

## Step 51 – Link PayPal in cassa e icona dei pagamenti in attesa ✅

Richiesta di Andrea del 2026-12-18. Il ritiro della prenotazione #4 (vendita #46, PayPal da pagare più avanti) ha richiesto circa 15 secondi: tutto registrato correttamente; il tempo è quello della lettura dei prodotti da WooCommerce, che di solito risponde in 1-2 secondi (probabilmente un primo tentativo scaduto dopo 10 secondi e poi riuscito).

- [x] Vendita diretta con PayPal (subito o più avanti): sotto l'importo il link paypal.biz/CerapersaBrand, con "Condividi" (sul telefono apre la condivisione, sul computer copia il link)
- [x] Statistiche, Vendite dirette: al posto della scritta "N in attesa di pagamento" un'icona di avviso, con il numero da pagare nel suggerimento
- [x] Prova in anteprima su computer e telefono (vendita finta solo in locale, poi tolta); worker 1,90 MiB

**Fatto quando**: il link PayPal si manda al cliente con un tocco e la riga delle vendite dirette resta pulita.
---

## Step 52 – Date dei mercatini d'archivio ✅

Richiesta di Andrea del 2026-12-18. Nei fogli Excel c'era solo il giorno della settimana: date prese dal calendario eventi del sito (2025 e 2026), bazArt 2025 (Handmade Garden, 1° giugno) e Cobue 2026 (Cantina di Idee, 7 giugno) confermati da Andrea. Il 2024 non è sul sito: resta solo l'anno.

- [x] Migrazione 0029: data (e ultimo giorno se più di uno) per 17 mercatini d'archivio; "Cobue" 2026 diventa "Cobue – Cantina di Idee". Solo colonne e aggiornamenti, nessun dato tolto
- [x] Statistiche: data sotto il nome (es. "7–8 dic · d'archivio"), mercatini d'archivio dal più recente, quelli senza data in fondo
- [x] Prova in anteprima; worker 1,90 MiB

**Fatto quando**: i mercatini d'archivio del 2025 e del 2026 hanno la loro data nelle statistiche.
---

## Step 53 – Pulizia del progetto e freccia delle select ✅

Richiesta di Andrea del 2026-12-18: togliere i file che non servono senza toccare il funzionamento e i dati dell'app (database online e locale, migrazioni, chiavi e script restano).

- [x] Codice mai usato tolto: `coming-soon.tsx`, `ui/card.tsx`, la dipendenza `next-themes`
- [x] Tolti piani e specifiche degli Step 42-44 in `docs/` (restano nella cronologia git)
- [x] Solo in locale: tolti gli appunti di lavoro finiti (`.superpowers`), una cache TypeScript avanzata e la cartella `.claude` vuota; fogli Excel 2025/2026 e `costi-produzione.json` spostati fuori dal progetto (non cancellati). La cache `.next` resta: il server di sviluppo era acceso
- [x] Select: freccia disegnata dall'app, staccata dal bordo destro (utility `select-arrow`)
- [x] Lint, typecheck, test e build; worker 1,90 MiB

**Fatto quando**: nel progetto restano solo i file che servono e le select hanno la freccia ben distanziata.
---

## Step 54 – Produzione: disponibile tolta la produzione in programma ✅

Richiesta di Andrea del 2026-12-26: con 50 bottiglie e 20 spray di Iris già in programma, aggiungendo altra produzione le bottiglie disponibili devono essere 30. Lo stesso per le candele.

- [x] Calcolatore e "Cosa puoi realizzare" (candele e spray) contano il disponibile: giacenza meno quello che tutta la produzione in programma userà, candele e spray insieme, fragranze comprese, mai sotto zero
- [x] Nel calcolatore: "disponibili 30 pz (20 pz già in programma)"; la giacenza del Magazzino e la Lista della spesa non cambiano
- [x] Test con l'esempio di Andrea; prova in anteprima con valori temporanei nel D1 locale (poi rimessi a posto); worker 1,90 MiB

**Fatto quando**: quello che è già in programma non risulta più disponibile per nuova produzione.
---

## Step 55 – Lista della spesa: solo da comprare, totali, PDF vero ✅

Richiesta di Andrea del 2026-12-26: in "Da comprare" solo quello che va comprato, il totale dei pezzi in Candele e Spray, un PDF più bello e ordinato che funzioni anche dal telefono.

- [x] Da comprare: solo le materie che mancano, con "Compra X" in evidenza, "serve · hai", fornitore, nome originale e link; quelle che bastano in una riga chiusa "N materie bastano già"; se non manca niente "Hai tutto quello che serve"
- [x] In programma: "212 candele da produrre", "15 spray da produrre" in testa a Candele e Spray
- [x] PDF creato nel browser con pdf-lib (caricato solo al clic, sul server un modulo vuoto via alias di Turbopack): A4, "Lista-della-spesa-AAAA-MM-GG.pdf", da produrre con i totali, da comprare per categoria con la casella da spuntare, numeri di pagina
- [x] Sul telefono, nell'avviso "Apri questa pagina dal computer", il pulsante "Scarica la lista della spesa (PDF)": condivisione (Salva su File, WhatsApp…) o download
- [x] Tolta la pagina di stampa /lista-spesa/stampa (ora rimanda a /lista-spesa)
- [x] Test su filtri, totali e PDF (anche su più pagine e con emoji); prova in anteprima a 1440 e 390 px con un programma temporaneo nel D1 locale (poi tolto); worker 1,89 MiB

**Fatto quando**: la lista mostra solo cosa comprare e il PDF si scarica bello e ordinato da computer e telefono.
---

## Controlli trasversali (in ogni step) 🆕

- **Limiti del piano gratuito Cloudflare**, da controllare **a ogni step** e dopo ogni nuova dipendenza:
  - dimensione del Worker: `npm run cf:size` (limite 3 MiB compressi; oggi ~0,95 MiB) — riportare il valore nel messaggio di commit dello step
  - tempo CPU per richiesta (10 ms sul piano gratuito; l'attesa delle risposte di WooCommerce non conta): niente elaborazioni pesanti lato server
  - richieste giornaliere (100.000/giorno): attenzione al polling degli avvisi (Step 9) e ai refresh automatici
  - preferire dipendenze leggere; verificare il peso prima di aggiungerne una grande

- Le chiavi WooCommerce non arrivano mai al browser (solo codice lato server)
- `npm run lint`, `npm run typecheck`, test e `npm run build` passano prima di ogni commit
- Gli importi si calcolano sempre in centesimi interi
- Ogni scrittura su WooCommerce si prova **solo sul prodotto di test** (sito live, protetto da `WOO_WRITE_ALLOWLIST`) e gli ordini di prova si annullano subito dopo
- Un commit dedicato per step, nell'ordine della lista
- I messaggi dell'interfaccia sono in italiano
