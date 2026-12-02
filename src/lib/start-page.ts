import "server-only";
import type { D1Database } from "./db/d1";
import { getActiveEvent } from "./event-stock-repo";

/** Pagina da cui si parte senza evento attivo (percorso guidato: evento → carico → cassa). */
export const NO_EVENT_PAGE = "/eventi";

/**
 * Dove entrare dopo l'accesso: senza evento attivo sempre dalla pagina Eventi,
 * altrimenti la pagina richiesta.
 */
export async function entryPath(db: D1Database, next: string): Promise<string> {
  return (await getActiveEvent(db)) ? next : NO_EVENT_PAGE;
}
