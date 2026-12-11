import { z } from "zod";
import type { Parsed } from "./costs";
import type { ProductKind } from "./product-kinds";

/** Archivio fragranze (Step 43): nome in cassa, nome del fornitore, uso, giacenza in grammi. */
export const FRAGRANCE_USES = ["candele", "spray", "entrambi"] as const;
export type FragranceUse = (typeof FRAGRANCE_USES)[number];

export const USE_LABELS: Record<FragranceUse, string> = {
  candele: "Candele",
  spray: "Spray",
  entrambi: "Candele e spray",
};

export interface Fragrance {
  id: number;
  name: string;
  original_name: string | null;
  supplier: string | null;
  url: string | null;
  uses: FragranceUse;
  stock_g: number;
  note: string | null;
  updated_at: string;
  updated_by: number | null;
}

export interface FragranceInput {
  name: string;
  originalName: string | null;
  supplier: string | null;
  url: string | null;
  uses: FragranceUse;
  note: string | null;
}

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const schema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome della fragranza").max(80, "Nome troppo lungo"),
  originalName: optionalText(120, "Nome originale troppo lungo"),
  supplier: optionalText(80, "Fornitore troppo lungo"),
  url: optionalText(500, "Link troppo lungo").refine(
    (v) => v === null || /^https?:\/\/\S+$/.test(v),
    "Il link deve iniziare con https://",
  ),
  uses: z.enum(FRAGRANCE_USES, { error: "Uso non valido" }),
  note: optionalText(1000, "Nota troppo lunga"),
});

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

export function parseFragranceInput(data: Record<string, unknown>): Parsed<FragranceInput> {
  const r = schema.safeParse({
    name: str(data.name),
    originalName: str(data.originalName),
    supplier: str(data.supplier),
    url: str(data.url),
    uses: str(data.uses),
    note: str(data.note),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  return { ok: true, value: r.data };
}

/** Giacenza scritta a mano ("0", "12,5") → grammi ≥ 0 con al massimo 3 decimali. */
export function parseGrams(text: string): number | null {
  const v = text.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(v)) return null;
  return Number(v);
}

/** La fragranza va bene per questo tipo di prodotto? ("altro" accetta tutto) */
export const fitsKind = (uses: FragranceUse, kind: ProductKind) =>
  kind === "altro" || uses === "entrambi" || (uses === "candele") === (kind === "candela");
