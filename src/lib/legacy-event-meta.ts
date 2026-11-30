import { z } from "zod";
import type { CpEvent } from "./catalog";
import type { WooMetaData } from "./woo/types";

/**
 * Vecchio formato (fino allo spostamento in D1): evento e pezzi al banco nei metadati dei prodotti.
 * Serve solo a importare i dati esistenti in D1 e a ripulire i prodotti.
 */
export const LEGACY_META_EVENT = "_cp_event";
export const LEGACY_META_EVENT_STOCK = "_cp_event_stock";

const getMeta = (meta: WooMetaData[], key: string): unknown =>
  meta.find((m) => m.key === key)?.value;

const eventSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export function readLegacyEvent(meta: WooMetaData[]): CpEvent | null {
  let raw = getMeta(meta, LEGACY_META_EVENT);
  if (typeof raw === "string") {
    if (!raw.trim().startsWith("{")) return null;
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const parsed = eventSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** null se assente o vuoto (non contato). */
export function readLegacyEventStock(meta: WooMetaData[]): number | null {
  const raw = getMeta(meta, LEGACY_META_EVENT_STOCK);
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === ""))
    return null;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim()) : NaN;
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export const hasLegacyMeta = (meta: WooMetaData[]) =>
  meta.some(
    (m) =>
      (m.key === LEGACY_META_EVENT || m.key === LEGACY_META_EVENT_STOCK) &&
      m.value !== "" &&
      m.value !== null,
  );
