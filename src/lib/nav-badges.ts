import type { D1Database } from "./db/d1";
import { getOnlineStatus } from "./online-sync";
import { hasOverdueReservations } from "./reservations";
import { isoDateInRome } from "./time";

/**
 * Pallini di avviso sulle voci del menu, per percorso della voce (sezione e voce figlia con lo
 * stesso percorso hanno lo stesso pallino):
 * - Cassa: avvisi degli ordini online da gestire al banco (evento attivo)
 * - Eventi: controllo degli ordini online non riuscito o webhook da sistemare (evento attivo)
 * - Statistiche: vendite dirette in attesa di pagamento
 * - Prenotazioni: prenotazioni aperte con il giorno di ritiro già passato
 */
export type NavBadges = Partial<Record<string, boolean>>;

/** Solo letture su D1, in parallelo: si calcola a ogni pagina della cassa. */
export async function navBadges(db: D1Database, activeEventId: string | null): Promise<NavBadges> {
  const [alerts, online, awaiting, overdue] = await Promise.all([
    activeEventId
      ? db
          .prepare(
            "SELECT 1 AS x FROM online_alerts WHERE event_id = ? AND handled_at IS NULL LIMIT 1",
          )
          .bind(activeEventId)
          .first()
      : null,
    activeEventId ? getOnlineStatus(db) : null,
    db
      .prepare(
        `SELECT 1 AS x FROM sales WHERE channel = 'diretta' AND status = 'completed'
           AND pay_later = 1 AND paid_at IS NULL LIMIT 1`,
      )
      .first(),
    hasOverdueReservations(db, isoDateInRome()),
  ]);
  return {
    "/": alerts !== null,
    "/eventi":
      online !== null && (online.ordersError !== null || Boolean(online.webhooks?.problem)),
    "/statistiche": awaiting !== null,
    "/prenotazioni": overdue,
  };
}
