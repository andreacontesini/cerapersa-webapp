"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { deleteArchiveYear, parseArchiveInput, saveArchiveYear } from "@/lib/stats";

export interface ArchiveResult {
  ok?: true;
  error?: string;
}

const NOT_LOGGED = { error: "Sessione scaduta: accedi di nuovo." };

/** Lordo d'archivio di un anno (inserito o corretto). */
export async function saveArchiveAction(input: {
  year: string;
  amount: string;
  note: string;
  events: string;
}): Promise<ArchiveResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parseArchiveInput(input);
  if (!parsed.ok) return { error: parsed.error };
  await saveArchiveYear(getDb(), parsed.value, me.id);
  refresh();
  return { ok: true };
}

export async function deleteArchiveAction(year: number): Promise<ArchiveResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!Number.isInteger(year)) return { error: "Anno non valido." };
  await deleteArchiveYear(getDb(), year);
  refresh();
  return { ok: true };
}
