"use server";

import { refresh } from "next/cache";
import { hasValidSession } from "@/lib/auth/server";
import { readActiveEvent } from "@/lib/catalog";
import { EnvError } from "@/lib/env";
import { makeEvent, parseEventInput, type EventInput } from "@/lib/event-input";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { fetchPosRawProducts, writeEventToProducts } from "@/lib/events";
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

/** Stato attuale letto direttamente da WooCommerce (senza cache): le regole vanno verificate sui dati veri. */
async function freshState() {
  return readActiveEvent(await fetchPosRawProducts());
}

export async function createEvent(
  _prev: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const parsed = parseEventInput({ name: formData.get("name"), date: formData.get("date") });
  if (!parsed.ok) return { fieldErrors: parsed.errors };
  try {
    const state = await freshState();
    if (state.status === "active") {
      return {
        error: `C'è già un evento attivo (${state.event.name}). Chiudilo prima di crearne un altro.`,
      };
    }
    if (state.status === "conflict") {
      return {
        error: "I prodotti riportano eventi diversi: ripara l'evento prima di crearne uno nuovo.",
      };
    }
    await writeEventToProducts(makeEvent(parsed.value));
  } catch (e) {
    return describe(e);
  }
  await invalidateCatalog().catch((e) => console.error("Aggiornamento copia catalogo", e));
  refresh();
  return { ok: true };
}

export async function updateEvent(
  _prev: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const parsed = parseEventInput({ name: formData.get("name"), date: formData.get("date") });
  if (!parsed.ok) return { fieldErrors: parsed.errors };
  try {
    const state = await freshState();
    if (state.status !== "active") return { error: "Nessun evento attivo da modificare." };
    // Stesso id: le vendite già registrate restano collegate all'evento
    await writeEventToProducts(makeEvent(parsed.value, state.event.id));
  } catch (e) {
    return describe(e);
  }
  await invalidateCatalog().catch((e) => console.error("Aggiornamento copia catalogo", e));
  refresh();
  return { ok: true };
}

export async function repairEvent(
  _prev: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  if (!(await hasValidSession())) return NOT_LOGGED;
  const eventId = String(formData.get("eventId") ?? "");
  try {
    const state = await freshState();
    if (state.status !== "conflict") {
      refresh();
      return { ok: true };
    }
    const chosen = state.events.find((e) => e.id === eventId);
    if (!chosen) return { error: "Evento non trovato: ricarica la pagina." };
    await writeEventToProducts(chosen);
  } catch (e) {
    return describe(e);
  }
  await invalidateCatalog().catch((e) => console.error("Aggiornamento copia catalogo", e));
  refresh();
  return { ok: true };
}
