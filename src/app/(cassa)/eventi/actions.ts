"use server";

import { refresh } from "next/cache";
import { hasValidSession } from "@/lib/auth/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { EnvError, getBrevoEnv, getWooEnv } from "@/lib/env";
import { makeEvent, parseEventInput, type EventInput } from "@/lib/event-input";
import { getActiveEvent } from "@/lib/event-stock-repo";
import {
  deactivateEvent,
  deleteClosedEvent,
  deletePlannedEvent,
  getEvent,
  insertEvent,
  setEventStatus,
  updateEventDetails,
} from "@/lib/events-repo";
import { runPreflight } from "@/lib/preflight";
import { systemLog } from "@/lib/system-log";
import { WooError, WooWriteBlockedError } from "@/lib/woo/errors";

export interface EventFormState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Partial<Record<keyof EventInput, string>>;
}

const NOT_LOGGED = { error: "Sessione scaduta: accedi di nuovo." };

function describe(e: unknown): EventFormState {
  if (e instanceof WooError || e instanceof WooWriteBlockedError || e instanceof EnvError) {
    return { error: e.message };
  }
  throw e;
}

async function done(opts: { catalogFresh?: boolean } = {}): Promise<EventFormState> {
  if (!opts.catalogFresh) {
    await invalidateCatalog().catch((e) => console.error("Aggiornamento copia catalogo", e));
  }
  refresh();
  return { ok: true };
}

/**
 * Prova generale subito dopo l'attivazione (non blocca: l'evento resta attivo comunque).
 * Rilegge anche il catalogo: se ci riesce, la copia è già aggiornata.
 */
async function preflightAfterActivation(event: { id: string; date: string }): Promise<boolean> {
  try {
    const db = getDb();
    const res = await runPreflight(db, { woo: getWooEnv(), brevo: getBrevoEnv }, event);
    const issues = res.checks.filter((c) => c.status !== "ok");
    await systemLog(db, {
      level: issues.some((c) => c.status === "error") ? "error" : issues.length ? "warn" : "info",
      source: "controlli",
      message:
        issues.length === 0
          ? "Prova generale: tutto pronto"
          : `Prova generale: ${issues.map((c) => `${c.label} (${c.detail})`).join("; ")}`,
    });
    return res.checks.find((c) => c.id === "catalog")?.status !== "error";
  } catch (e) {
    await systemLog(getDb(), {
      level: "error",
      source: "controlli",
      message: "Prova generale non riuscita",
      detail: e,
    });
    return false;
  }
}

/** Si può attivare un evento solo se non ce n'è già uno attivo. */
async function canActivate(): Promise<string | null> {
  const active = await getActiveEvent(getDb());
  return active
    ? `C'è già un evento attivo (${active.name}). Chiudilo dalla pagina Carico prima di attivarne un altro.`
    : null;
}

const readInput = (formData: FormData) =>
  parseEventInput({
    name: formData.get("name"),
    date: formData.get("date"),
    location: formData.get("location"),
  });

/** Nuovo evento: tra i prossimi oppure subito attivo (intent = "activate"). */
export async function createEvent(
  _prev: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const parsed = readInput(formData);
  if (!parsed.ok) return { fieldErrors: parsed.errors };
  const activate = formData.get("intent") === "activate";
  const event = makeEvent(parsed.value);
  try {
    if (activate) {
      const blocked = await canActivate();
      if (blocked) return { error: blocked };
    }
    await insertEvent(getDb(), {
      ...event,
      location: parsed.value.location,
      status: activate ? "active" : "planned",
    });
  } catch (e) {
    return describe(e);
  }
  if (activate) return done({ catalogFresh: await preflightAfterActivation(event) });
  return done();
}

/** Modifica nome, data e luogo. Se l'evento è attivo si aggiornano anche i prodotti. */
export async function updateEvent(
  _prev: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const parsed = readInput(formData);
  if (!parsed.ok) return { fieldErrors: parsed.errors };
  const id = String(formData.get("id") ?? "");
  try {
    const db = getDb();
    const row = await getEvent(db, id);
    if (!row) return { error: "Evento non trovato: ricarica la pagina." };
    if (row.status === "closed") return { error: "Un evento concluso non si può modificare." };
    // Stesso id: le vendite già registrate restano collegate all'evento
    await updateEventDetails(db, id, parsed.value);
  } catch (e) {
    return describe(e);
  }
  return done();
}

export async function activateEvent(id: string): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  try {
    const db = getDb();
    const row = await getEvent(db, id);
    if (!row || row.status !== "planned") return { error: "Evento non trovato tra i prossimi." };
    const blocked = await canActivate();
    if (blocked) return { error: blocked };
    await setEventStatus(db, id, "active");
    return done({ catalogFresh: await preflightAfterActivation(row) });
  } catch (e) {
    return describe(e);
  }
}

/** "Ripeti la prova" per l'evento attivo (es. la mattina del mercatino). */
export async function rerunPreflightAction(id: string): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const active = await getActiveEvent(getDb());
  if (!active || active.id !== id)
    return { error: "L'evento non è più attivo: ricarica la pagina." };
  const catalogFresh = await preflightAfterActivation(active);
  return done({ catalogFresh });
}

export async function deleteEvent(id: string): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  await deletePlannedEvent(getDb(), id);
  return done();
}

/** Elimina dallo storico un evento concluso con le sue statistiche (solo D1). */
export async function deleteClosedEventAction(id: string): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const ok = await deleteClosedEvent(getDb(), id);
  if (!ok) return { error: "Si possono eliminare solo gli eventi conclusi." };
  return done();
}

const DEACTIVATE_ERRORS = {
  "not-active": "L'evento non è più attivo: ricarica la pagina.",
  "has-sales":
    "L'evento ha già delle vendite: non si può disattivare. Per finirlo chiudilo dalla pagina Carico.",
  "open-alerts":
    "Ci sono avvisi di ordini online da gestire in cassa: gestiscili prima di disattivare l'evento.",
} as const;

/** Evento attivo non ancora iniziato → torna tra i prossimi, con il carico svuotato (solo D1). */
export async function deactivateEventAction(id: string): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const res = await deactivateEvent(getDb(), id);
  if (res !== "ok") return { error: DEACTIVATE_ERRORS[res] };
  return done();
}
