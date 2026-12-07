# Cerapersa – Cassa eventi

App-cassa personale per le vendite ai mercatini, collegata a WooCommerce (cera-persa.it).
Si usa da un solo dispositivo (Mac, via browser). Ogni vendita crea un ordine su WooCommerce
e scala la giacenza in tempo reale; i pagamenti con carta si battono a mano nell'app SumUp.

## Stack

- Next.js (App Router, TypeScript), Tailwind CSS, shadcn/ui
- Zustand (carrello)
- WooCommerce REST API v3, chiamata solo lato server
- Nessun database esterno: i dati degli eventi vivono su WooCommerce
- Sempre online: nessuna modalità offline

## Avvio in locale

```bash
npm install
cp .env.example .env.local   # poi compila le variabili
npm run dev                  # http://localhost:3000
```

## Script

| Comando                | Cosa fa                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `npm run dev`          | Server di sviluppo                                          |
| `npm run build`        | Build di produzione Next.js                                 |
| `npm run lint`         | ESLint                                                      |
| `npm run typecheck`    | Controllo dei tipi TypeScript                               |
| `npm test`             | Test unitari (Vitest)                                       |
| `npm run format`       | Formatta il codice con Prettier                             |
| `npm run format:check` | Verifica la formattazione                                   |
| `npm run preview`      | Build Cloudflare e anteprima locale con Wrangler            |
| `npm run cf:size`      | Build Cloudflare e controllo del limite di 3 MiB del Worker |

## Hosting

Cloudflare Workers (piano gratuito) tramite OpenNext, Worker `cerapersa`. Ogni push su `main`
viene pubblicato automaticamente. Le variabili d'ambiente si impostano in Cloudflare →
Settings → Variables and Secrets (tipo **Secret**). GitHub Actions esegue lint, test e il
controllo della dimensione del Worker a ogni push.

## Variabili d'ambiente

Vedi [`.env.example`](.env.example).

| Variabile             | Uso                                       |
| --------------------- | ----------------------------------------- |
| `WOO_BASE_URL`        | URL del negozio WooCommerce               |
| `WOO_CONSUMER_KEY`    | Chiave REST (lettura e scrittura)         |
| `WOO_CONSUMER_SECRET` | Segreto REST                              |
| `APP_PASSWORD`        | Password comune del solo primo avvio      |
| `SESSION_SECRET`      | Segreto per firmare il cookie di sessione |
| `WOO_WEBHOOK_SECRET`  | Segreto dei webhook degli ordini          |

## Accesso e operatori

Ognuno entra con **nome utente e password propri** (utenti su D1, password con hash PBKDF2).
Vendite, annullamenti, cambi di pagamento e spese registrano chi li ha fatti.

- **Primo avvio**: finché non esiste nessun utente, la pagina di accesso chiede la password
  comune (`APP_PASSWORD`) e porta a "Crea il tuo account". Creato il primo account, la password
  comune non vale più (la variabile si può togliere da Cloudflare).
- **Altri operatori**: dalla pagina Account (nome in alto a destra) si crea l'account con una
  password provvisoria; al primo accesso l'operatore sceglie la sua.
- **Cambio password** dalla pagina Account (serve quella attuale): gli altri dispositivi dello
  stesso utente devono rientrare.

### Password dimenticata

Non c'è recupero via email: le password non si possono leggere, si sostituiscono. Dal Mac, nella
cartella del progetto (serve `npx wrangler login` fatto una volta):

```bash
npm run user:password -- gilda                     # chiede due volte la nuova password
npm run user:password -- gilda --create "Gilda"    # crea un utente (es. se non ce n'è nessuno)
npm run user:password -- gilda --local             # sul database di sviluppo
```

La nuova password vale subito; le sessioni aperte di quell'utente si chiudono.

## Installare l'app (Mac e telefono)

La cassa si installa come un'app: icona nel Dock, finestra propria senza barra degli indirizzi.
È sempre la stessa webapp online (gli aggiornamenti arrivano da soli, serve la rete).

- **Mac, Safari**: apri la cassa → menu File → **Aggiungi al Dock**.
- **Mac, Chrome**: icona **Installa** a destra nella barra degli indirizzi (oppure menu ⋮ →
  Trasmetti, salva e condividi → Installa pagina come app).
- **iPhone**: Safari → Condividi → **Aggiungi alla schermata Home**.
- **Android**: Chrome → menu ⋮ → **Installa app**.

L'app installata con Safari ha cookie propri: al primo avvio si rifà l'accesso. Manifest e icone
sono in `public/` (`manifest.webmanifest`, `icons/`, `apple-touch-icon.png`) e raggiungibili
senza login. Le icone nascono dal simbolo (`public/brand/simbolo.svg`) su sfondo bianco: dopo
averlo cambiato, rigenerarle con `node scripts/app-icons.mjs`.

## Registro

Dal menu col proprio nome (in alto a destra) → **Registro**: ordini online ricevuti o recuperati,
webhook riattivati, invii a Brevo non riusciti, controlli periodici ed errori del server, con
filtri per gravità e origine. Un pallino rosso sul nome segnala errori nelle ultime 24 ore. Le
voci restano 60 giorni (tabella D1 `system_log`); le stesse righe sono anche nei log di Cloudflare.

## Struttura

```
src/
  app/              # pagine e route handler (App Router)
  components/ui/    # componenti shadcn/ui
  components/pos/   # componenti della cassa
  lib/woo/          # client WooCommerce (solo server)
  stores/           # store Zustand (carrello)
  hooks/            # hook React
  types/            # tipi condivisi
```

## Modello dati (su WooCommerce)

- **Giacenza totale**: `stock_quantity` (casa + evento)
- **Giacenza evento**: metadato prodotto `_cp_event_stock`
- **Giacenza casa**: totale − evento (calcolata)
- **Evento attivo**: metadato prodotto `_cp_event` (`{ id, name, date }`)
- **Metadati ordine**: `_cp_event_id`, `_cp_event_name`, `_cp_payment` (`contanti` | `sumup`), `_cp_source = pos`

## Roadmap

- Cose da fare: [TODO.md](TODO.md)
- Versione 1.0 (step 0–12, con scelte e verifiche): [STORICO.md](STORICO.md)

### Ordini online

Gli ordini del sito arrivano in due modi, con la stessa logica idempotente (`handleOnlineOrder`):

1. **Webhook** WooCommerce "Ordine creato" e "Ordine aggiornato" su `/api/webhooks/woo` (immediato).
2. **Controllo periodico** (`src/lib/online-sync.ts`): con un evento attivo, a cassa aperta, al massimo ogni 90 s il server rilegge gli ordini modificati e recupera quelli persi; ogni 5 minuti controlla i due webhook e li riattiva se WooCommerce li ha disattivati. Stato visibile nella pagina Eventi; in cassa compare un avviso se gli ordini non si riescono a controllare da oltre 10 minuti.
