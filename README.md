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
| `APP_PASSWORD`        | Password unica per accedere alla cassa    |
| `SESSION_SECRET`      | Segreto per firmare il cookie di sessione |
| `WOO_WEBHOOK_SECRET`  | Segreto del webhook `order.created`       |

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

1. ✅ Setup progetto
2. Connessione a WooCommerce
3. Protezione accesso
4. Gestione eventi
5. Giacenza evento
6. Interfaccia cassa
7. Creazione ordine
8. ~~Offline~~ (rimosso)
9. Ordini online durante l'evento (webhook)
10. Storico e annullamento
11. Riepilogo evento
12. Deploy (Netlify o Cloudflare, piano gratuito)
