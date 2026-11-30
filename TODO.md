# TODO – Cassa Cera Persa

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

- [x] **Eventi: nessuno storico.** Serve solo l'evento attivo (id, nome, data). Nessun plugin WordPress: l'evento attivo si salva nei metadati di un **prodotto tecnico** privato e nascosto (`[CASSA] Evento attivo`, virtuale, senza gestione scorte). Alla chiusura l'evento si cancella. Le vendite restano comunque riconoscibili negli ordini tramite `_cp_event_id` / `_cp_event_name`.
- [x] **Hosting gratuito, non Vercel.** Candidati: **Netlify** (piano gratuito, uso commerciale consentito, supporto nativo a Next.js) e **Cloudflare Workers** con OpenNext (piano gratuito). Si sceglie con un deploy di prova già allo Step 1, non alla fine.
- [x] **Prezzi IVA inclusa.** Il prezzo mostrato in cassa è quello finale pagato dal cliente. Va verificato allo Step 2 se in WooCommerce il calcolo delle tasse è attivo, perché in quel caso le righe d'ordine via REST vanno inviate al netto di IVA (vedi Step 7).
- [x] **Nessun documento fiscale.** L'app registra le vendite e non emette scontrini.
- [x] **Niente staging: si lavora sul sito live** con un **prodotto di test dedicato**. Di conseguenza:
  - durante lo sviluppo le scritture su WooCommerce sono **limitate al prodotto di test** da una variabile d'ambiente (`WOO_WRITE_ALLOWLIST`);
  - gli ordini di prova si annullano/eliminano subito dopo ogni test;
  - backup del sito prima del primo test di scrittura.

---

## Step 0 – Prerequisiti WooCommerce 🆕

- [ ] **Backup** completo del sito live (database + file) prima di qualsiasi test di scrittura
- [ ] Creare il **prodotto di test**: "TEST CASSA – non acquistare", semplice, gestione scorte attiva (es. 10 pezzi), prezzo IVA inclusa (es. 1 €), visibilità catalogo **nascosta** ma acquistabile (serve per provare il webhook degli ordini online allo Step 9), in una categoria "Test"
- [ ] Creare il **prodotto tecnico** "[CASSA] Evento attivo": privato, virtuale, senza gestione scorte, non acquistabile (contiene solo i metadati dell'evento)
- [ ] Annotare gli id dei due prodotti (andranno in `.env.local`)
- [ ] Verificare che il sito risponda in HTTPS e che i permalink non siano "semplici" (necessario per `/wp-json`)
- [ ] Verificare che firewall o plugin di sicurezza (Wordfence, Cloudflare, ecc.) non blocchino le chiamate REST da server esterni
- [ ] Controllare i ~30 prodotti: tutti **semplici**, con **gestione scorte attiva** e `stock_quantity` corretto; annotare eventuali prodotti variabili o senza gestione scorte
- [ ] Decidere come trattare i prodotti con backorder (ordini in arretrato) consentiti
- [ ] Verificare quali email invia WooCommerce alla creazione di un ordine (es. "Nuovo ordine" all'admin) e decidere se disattivarle per gli ordini della cassa
- **Fatto quando**: backup fatto, prodotto di test e prodotto tecnico creati, catalogo verificato.

---

## Step 1 – Setup progetto

- [x] Progetto Next.js (App Router, TypeScript) con Tailwind e shadcn/ui
- [x] ESLint e Prettier, struttura delle cartelle
- [x] README e `.env.example`
- [x] Repository GitHub collegato
- [x] Commit e push
- [ ] 🆕 Leggere le guide in `node_modules/next/dist/docs/`: questa versione di Next.js (16) ha cambiamenti incompatibili con le precedenti (es. `middleware.ts` diventa `proxy.ts`)
- [ ] 🆕 Impostare **Vitest** per i test unitari della logica di business (sconti, giacenze, coda offline)
- [ ] 🆕 GitHub Actions: lint, typecheck, test e build a ogni push
- [ ] 🆕 Validazione delle variabili d'ambiente all'avvio (es. con Zod) con errore chiaro se ne manca una
- [ ] 🆕 Fuso orario fisso `Europe/Rome` per date di eventi e ordini
- [ ] 🆕 **Deploy di prova** dello scheletro su Netlify e su Cloudflare (gratuiti): scegliere l'hosting ora, per scoprire subito eventuali incompatibilità con Next 16 (dimensione del bundle, limiti del piano gratuito, service worker)
- [ ] Commit e push

---

## Step 2 – Connessione a WooCommerce

- [ ] Generare le chiavi REST (lettura e scrittura) sul sito live e salvarle in `.env.local`
- [ ] Client WooCommerce lato server con fetch tipizzato (`src/lib/woo/`), con `import "server-only"`
- [ ] 🆕 **Protezione del live**: ogni scrittura (prodotti e ordini) passa da un controllo che, se `WOO_WRITE_ALLOWLIST` è impostata, blocca le modifiche a prodotti non elencati. In sviluppo contiene solo il prodotto di test e il prodotto tecnico; in produzione resta vuota
- [ ] 🆕 Leggere le impostazioni tasse di WooCommerce (`/settings/general` e `/settings/tax`): calcolo tasse attivo sì/no, prezzi IVA inclusa, aliquota; salvarle per lo Step 7
- [ ] 🆕 Gestione errori del client: timeout, nuovi tentativi su errori di rete o 5xx, messaggi di errore leggibili
- [ ] 🆕 Paginazione (`per_page=100`) per non perdere prodotti
- [ ] 🆕 Tipi TypeScript per Product, Order, LineItem e MetaData, con lettura sicura di `_cp_event_stock` (assente → 0)
- [ ] Endpoint `GET /api/products`: prodotti, prezzi, stock totale, giacenza evento, giacenza casa calcolata, categorie, immagine
- [ ] 🆕 Filtrare i prodotti non adatti alla cassa (non pubblicati, senza gestione scorte, variabili) o segnalarli; escludere sempre il prodotto tecnico; il prodotto di test compare solo in sviluppo
- [ ] 🆕 Verificare con un test reale che WooCommerce **accetti e restituisca** i metadati che iniziano con `_` (es. `_cp_event_stock`) via REST
- [ ] 🆕 Test unitari: calcolo giacenza casa = totale − evento (mai negativa)
- [ ] Commit e push
- **Fatto quando**: `/api/products` restituisce i 30 prodotti con le tre giacenze corrette.

---

## Step 3 – Protezione accesso

- [ ] Pagina di login con una sola password (`APP_PASSWORD`)
- [ ] Cookie di sessione firmato (`SESSION_SECRET`), `HttpOnly`, `Secure`, `SameSite=Lax`
- [ ] Protezione di tutte le pagine e le API (in Next 16 tramite `proxy.ts`, verificare nella documentazione)
- [ ] 🆕 Confronto della password in tempo costante (`timingSafeEqual`)
- [ ] 🆕 Limite ai tentativi di login sbagliati (rallentamento progressivo)
- [ ] 🆕 Sessione lunga (es. 30 giorni): la cassa non deve chiedere il login a metà mercatino, magari senza rete
- [ ] 🆕 Pulsante Logout
- [ ] 🆕 Escludere dalla protezione: `/login`, il webhook (protetto dalla firma), manifest e service worker
- [ ] Commit e push
- **Fatto quando**: senza login non si vede nessuna pagina e nessuna API risponde (401).

---

## Step 4 – Gestione eventi

- [ ] Pagina Eventi: creare un evento (nome, data) e impostarlo come attivo
- [ ] Salvare l'evento attivo su WooCommerce nei metadati del prodotto tecnico (`_cp_active_event` = `{ id, name, date }`, id generato come UUID)
- [ ] 🆕 Un solo evento attivo alla volta: non se ne crea un altro finché quello corrente non è chiuso (Step 5)
- [ ] 🆕 Nessuno storico degli eventi: alla chiusura il metadato si svuota
- [ ] 🆕 Nome dell'evento attivo sempre visibile nell'intestazione della cassa; senza evento attivo la cassa invita a crearne uno
- [ ] Commit e push

---

## Step 5 – Giacenza evento

- [ ] Pagina di carico: lista prodotti per categoria con totale, casa ed evento, e input per i pezzi portati
- [ ] Validazione: la giacenza evento non supera il totale (né lato client né lato server)
- [ ] Salvataggio di `_cp_event_stock` con batch update (`POST /products/batch`)
- [ ] 🆕 Rileggere i valori da WooCommerce subito prima del salvataggio: se il totale è cambiato nel frattempo (ordine online), avvisare
- [ ] 🆕 Scorciatoie: "porta tutto", "azzera", +/−
- [ ] 🆕 Stampa o esportazione della lista di carico (cosa mettere negli scatoloni)
- [ ] Pulsante "Chiudi evento" che azzera tutte le giacenze evento (WooCommerce resta invariato)
- [ ] 🆕 "Chiudi evento" con conferma e **bloccato** se ci sono vendite offline non sincronizzate o avvisi non gestiti
- [ ] 🆕 Prima di azzerare, mostrare la lista del rimanente da riportare a casa
- [ ] 🆕 "Chiudi evento" svuota anche l'evento attivo nel prodotto tecnico
- [ ] Commit e push

---

## Step 6 – Interfaccia cassa

- [ ] Griglia a pulsanti grandi per categoria e profumazione, con la giacenza evento visibile
- [ ] Prodotti a zero disattivati
- [ ] 🆕 Non si può aggiungere al carrello più pezzi della giacenza evento disponibile
- [ ] Carrello con Zustand: quantità, rimozione, totale
- [ ] 🆕 Carrello salvato (persist) in modo da non perderlo con un ricaricamento della pagina
- [ ] Sconto per riga, in euro o in percentuale
- [ ] 🆕 Regole dello sconto: mai sotto zero, percentuale tra 0 e 100, arrotondamento al centesimo; **calcoli in centesimi interi**, mai con numeri decimali
- [ ] 🆕 Test unitari di carrello e sconti
- [ ] Scelta del metodo di pagamento: Contanti o SumUp
- [ ] 🆕 Contanti: calcolo del resto (importo ricevuto → resto da dare)
- [ ] 🆕 SumUp: mostrare in grande l'importo da battere sul telefono, con conferma "pagamento riuscito"
- [ ] 🆕 Ricerca rapida per nome prodotto
- [ ] 🆕 Layout pensato per il Mac (schermo del portatile), pulsanti grandi, utilizzabile anche con il trackpad
- [ ] Commit e push

---

## Step 7 – Creazione ordine

- [ ] Server action che crea l'ordine **completato** con righe, sconti (`total` < `subtotal`) e metadati `_cp_event_id`, `_cp_event_name`, `_cp_payment`, `_cp_source=pos`
- [ ] 🆕 Metodo di pagamento WooCommerce coerente (`payment_method` / `payment_method_title`: "Contanti" o "SumUp") e `set_paid: true`
- [ ] 🆕 Verificare che la creazione dell'ordine completato **scali davvero** `stock_quantity` in WooCommerce (e una sola volta)
- [ ] 🆕 IVA: i prezzi sono IVA inclusa. Se in WooCommerce il calcolo tasse è attivo, le righe REST vanno inviate **al netto** (`lordo / (1 + aliquota)`) e WooCommerce aggiunge l'IVA; verificare che il totale dell'ordine coincida **al centesimo** con quello mostrato in cassa (test sugli arrotondamenti con sconti). Se il calcolo tasse è disattivo, si invia il lordo
- [ ] 🆕 Id idempotente (`_cp_client_id`, UUID generato nel client) **fin da subito**, prima di cercare un ordine esistente con lo stesso id
- [ ] 🆕 Rileggere la giacenza evento lato server prima di confermare (se nel frattempo è arrivato un ordine online)
- [ ] Scalare la giacenza evento dei prodotti venduti
- [ ] 🆕 Errore a metà (ordine creato ma giacenza evento non aggiornata): ritentare e registrare l'incongruenza, non creare un secondo ordine
- [ ] Messaggio di conferma e svuotamento del carrello
- [ ] 🆕 Numero d'ordine WooCommerce mostrato nella conferma
- [ ] Commit e push

---

## Step 8 – Offline

- [ ] Cache del catalogo in Dexie, aggiornata a ogni apertura
- [ ] 🆕 Giacenze locali scalate subito a ogni vendita (anche offline) per non vendere due volte l'ultimo pezzo
- [ ] Coda degli ordini in Dexie quando manca la rete, con id idempotente
- [ ] Sincronizzazione automatica al ritorno della rete
- [ ] 🆕 Sincronizzazione in ordine cronologico, una vendita alla volta, con nuovi tentativi a intervalli crescenti
- [ ] 🆕 Conflitti dopo la sincronizzazione (giacenza ormai insufficiente per un ordine online arrivato nel frattempo): l'ordine si registra comunque (la merce è già venduta) e la cassa mostra un avviso
- [ ] 🆕 Data e ora reali della vendita salvate nell'ordine (non l'ora della sincronizzazione)
- [ ] Indicatore di stato (online o offline, vendite in attesa)
- [ ] 🆕 Pagina o pannello "Vendite in attesa", con possibilità di forzare l'invio
- [ ] Service worker con Serwist e manifest PWA (icone, nome, colori)
- [ ] ⚠️🆕 Verificare la compatibilità di Serwist con Turbopack (Next 16); se necessario usare la build con webpack per il service worker
- [ ] 🆕 Test: aprire la cassa senza rete dopo averla installata come app, vendere, riconnettere e verificare che non ci siano doppioni
- [ ] Commit e push

---

## Step 9 – Ordini online durante l'evento

- [ ] Webhook WooCommerce `order.created` verso `/api/webhooks/woo`, con verifica della firma HMAC (`X-WC-Webhook-Signature`)
- [ ] Ignorare gli ordini con `_cp_source = pos`
- [ ] ⚠️🆕 Valutare se ascoltare anche `order.updated`: un ordine online appena creato può essere "in attesa di pagamento" e poi fallire o essere annullato
- [ ] 🆕 Idempotenza del webhook: WooCommerce può inviare due volte lo stesso evento → registrare gli id degli ordini già elaborati
- [ ] 🆕 Rispondere subito 200 alla richiesta di "ping" che WooCommerce invia alla creazione del webhook
- [ ] Per ogni riga: se la giacenza casa prima dell'ordine non bastava, creare un avviso e ridurre la giacenza evento
- [ ] 🆕 Formula: WooCommerce ha **già** scalato lo stock quando arriva il webhook → casa prima = (stock attuale + quantità ordinata) − giacenza evento
- [ ] 🆕 Gestire il caso parziale (es. 3 pezzi ordinati, 1 a casa → 2 dall'evento)
- [ ] Salvare gli avvisi nei metadati dell'ordine o dell'evento
- [ ] Banner degli avvisi nella cassa (polling ogni 30 secondi) con il pulsante "Messo da parte"
- [ ] 🆕 Il banner mostra numero d'ordine, cliente, prodotto e quantità da mettere da parte
- [ ] 🆕 Se l'ordine online viene poi annullato o rimborsato: ripristinare la giacenza evento o avvisare
- [ ] 🆕 Webhook ignorato se non c'è un evento attivo
- [ ] Commit e push

---

## Step 10 – Storico e annullamento

- [ ] Lista delle vendite dell'evento attivo (ora, righe, totale, metodo di pagamento)
- [ ] Annullamento: ordine annullato su WooCommerce e giacenza evento ripristinata
- [ ] 🆕 Verificare che l'annullamento su WooCommerce **ripristini** `stock_quantity` automaticamente (e una sola volta)
- [ ] 🆕 Conferma prima di annullare; un ordine già annullato non si può annullare di nuovo
- [ ] 🆕 Annullamento di una vendita ancora in coda offline (si toglie dalla coda, nessuna chiamata a WooCommerce)
- [ ] 🆕 Valutare "modifica metodo di pagamento" per correggere un errore (contanti ↔ SumUp) senza annullare la vendita
- [ ] Commit e push

---

## Step 11 – Riepilogo evento (nice to have)

- [ ] Totale incassato, diviso tra contanti e SumUp
- [ ] Pezzi venduti per prodotto
- [ ] ~~Selezione degli eventi passati~~ (rimosso: nessuno storico degli eventi)
- [ ] 🆕 Riepilogo dell'evento attivo, mostrato anche prima di "Chiudi evento"
- [ ] 🆕 Totale sconti concessi e numero di vendite (scontrino medio)
- [ ] 🆕 Quadratura di cassa: fondo cassa iniziale + contanti incassati = contanti attesi a fine giornata
- [ ] 🆕 Confronto del totale SumUp con il report dell'app SumUp
- [ ] 🆕 Esportazione in CSV
- [ ] Commit e push

---

## Step 12 – Deploy

- [ ] Deploy sull'hosting gratuito scelto allo Step 1 (Netlify o Cloudflare) con le variabili d'ambiente (`SESSION_SECRET` nuovo, `WOO_WRITE_ALLOWLIST` vuota)
- [ ] 🆕 Generare nuove chiavi REST dedicate alla produzione, diverse da quelle usate in sviluppo
- [ ] Configurare il webhook WooCommerce con l'URL di produzione e il segreto
- [ ] 🆕 Installare l'app come PWA sul Mac e verificare l'apertura offline
- [ ] Test completo con un evento di prova: carico → vendita contanti → vendita SumUp con sconto → vendita offline → ordine online con avviso → annullamento → riepilogo → chiusura evento
- [ ] 🆕 Annullare/eliminare gli ordini di prova e ricontrollare che le giacenze di produzione siano corrette
- [ ] Commit, push e tag `v1.0`

---

## Step 13 – Manutenzione e documentazione 🆕

- [ ] Manuale d'uso breve (1 pagina): cosa fare prima, durante e dopo un mercatino
- [ ] Procedura di emergenza: cosa fare se l'app non funziona al banco (annotare a mano, poi inserire dopo)
- [ ] Logging degli errori lato server (log di Vercel o servizio tipo Sentry)
- [ ] Rotazione delle chiavi REST e della password: dove cambiarle
- [ ] Aggiornare il README con lo stato finale e il funzionamento

---

## Controlli trasversali (in ogni step) 🆕

- [ ] Le chiavi WooCommerce non arrivano mai al browser (solo codice lato server)
- [ ] `npm run lint`, `npm run typecheck`, test e `npm run build` passano prima di ogni commit
- [ ] Gli importi si calcolano sempre in centesimi interi
- [ ] Ogni scrittura su WooCommerce si prova **solo sul prodotto di test** (sito live, protetto da `WOO_WRITE_ALLOWLIST`) e gli ordini di prova si annullano subito dopo
- [ ] Un commit dedicato per step, nell'ordine della lista
- [ ] I messaggi dell'interfaccia sono in italiano
