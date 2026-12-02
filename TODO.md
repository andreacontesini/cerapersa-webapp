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
- **Menu guidato**: ordine Eventi → Carico → Cassa → Vendite; senza evento attivo funziona solo Eventi (le altre voci sono spente e le pagine rimandano a Eventi, tranne il riepilogo di un evento concluso in Vendite).
- **Registro di sistema** (`/registro`, dal menu dell'operatore): ogni nuovo evento dietro le quinte o errore va scritto con `systemLog()` (`src/lib/system-log.ts`), mai in modo ripetitivo (solo al primo errore di una serie e al ritorno alla normalità). Tenuto 60 giorni.
- **Niente spostamenti di layout ai clic**: ciò che compare dopo un'azione (errori, resto, sconti, pulsanti secondari) ha il suo spazio già riservato o sta sovrapposto nella stessa cella; testi dei pulsanti che cambiano non ne cambiano la larghezza.
- **Carico bloccato dalla prima vendita valida**: si modifica solo dopo "Sblocca carico" con conferma (controllo anche sul server); dopo il salvataggio torna bloccato.
- **Nessun ordine di prova sul negozio** (compaiono nell'app WooCommerce con notifica): la logica degli ordini online si prova con notifiche firmate simulate.

---

## Idee da valutare

Proposte non ancora decise; diventano step solo dopo il via.

- **Fondo cassa e conta di fine giornata**: fondo all'attivazione, conta dei contanti alla chiusura, differenza con l'atteso
- **"Ultimi pezzi" in cassa**: tessera segnalata quando restano 1–2 pezzi al banco
- **Carico suggerito** dal mercatino precedente (carico o venduto)
- **Duplica evento** ricorrente (stesso nome e luogo, nuova data)
- **Confronto tra mercatini**: incasso, netto, scontrino medio, prodotti più venduti nel tempo, vendite per ora
- **Copia di sicurezza di D1** periodica, con procedura di ripristino
- **Ricevuta di cortesia via email** (non fiscale), solo se utile
