import { z } from "zod";

/**
 * Magazzino unico delle materie prime (Step 44): niente prezzi, quantità nell'unità dell'elemento.
 * Le produzioni di candele e spray pescano da qui.
 */

export const STOCK_CATEGORIES = ["ingredienti", "accessori", "fragranze"] as const;
export type StockCategory = (typeof STOCK_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<StockCategory, string> = {
  ingredienti: "Ingredienti",
  accessori: "Accessori",
  fragranze: "Fragranze",
};

export const STOCK_UNITS = ["g", "ml", "pz"] as const;
export type StockUnit = (typeof STOCK_UNITS)[number];

export const STOCK_USES = ["candele", "spray", "entrambi"] as const;
export type StockUse = (typeof STOCK_USES)[number];
export const USE_LABELS: Record<StockUse, string> = {
  candele: "Candele",
  spray: "Spray",
  entrambi: "Candele e spray",
};

export const PRODUCTION_KINDS = ["candela", "spray"] as const;
export type ProductionKind = (typeof PRODUCTION_KINDS)[number];
export const isProductionKind = (v: unknown): v is ProductionKind =>
  v === "candela" || v === "spray";
export const KIND_TITLES: Record<ProductionKind, string> = { candela: "Candele", spray: "Spray" };

/** Uso che corrisponde al tipo di produzione. */
export const kindUse = (kind: ProductionKind) => (kind === "candela" ? "candele" : "spray");

/** L'elemento si può usare per quel tipo di produzione. */
export const fitsKind = (uses: StockUse, kind: ProductionKind) =>
  uses === "entrambi" || uses === kindUse(kind);

/** "1 candela", "12 candele", "3 spray" */
export const piecesLabel = (kind: ProductionKind, n: number) =>
  kind === "spray" ? `${n} spray` : `${n} ${n === 1 ? "candela" : "candele"}`;

export interface StockItem {
  id: number;
  name: string;
  category: StockCategory;
  unit: StockUnit;
  uses: StockUse;
  stock_qty: number;
  original_name: string | null;
  supplier: string | null;
  url: string | null;
  note: string | null;
  updated_at: string;
  updated_by: number | null;
}

/** Riga di formula per un pezzo; item_id null = posto della fragranza (scelta nel calcolatore). */
export interface FormulaLine {
  id: number;
  kind: ProductionKind;
  item_id: number | null;
  qty: number;
}

/** Riga della produzione unica. */
export interface PlanRow {
  id: number;
  kind: ProductionKind;
  fragrance_id: number;
  qty: number;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export const MAX_PIECES = 9999;

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** Numero scritto a mano con al massimo 3 decimali ("12,5") o null. */
function parseNumber(text: unknown): number | null {
  const raw = str(text).trim();
  // "1.000" all'italiana sono mille, non uno: col punto e tre cifre si chiede la virgola
  if (/^\d+\.\d{3}$/.test(raw)) return null;
  const v = raw.replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(v)) return null;
  return Number(v);
}

/** Quantità di una formula o di un arrivo: maggiore di zero. */
export function parseQty(text: unknown): number | null {
  const n = parseNumber(text);
  return n !== null && n > 0 ? n : null;
}

/** Giacenza vera (Correggi): zero compreso. */
export const parseStock = (text: unknown): number | null => parseNumber(text);

/** Pezzi interi da 1 a 9999. */
export function parsePieces(text: unknown): number | null {
  const v = str(text).trim();
  if (!/^\d{1,4}$/.test(v)) return null;
  const n = Number(v);
  return n >= 1 && n <= MAX_PIECES ? n : null;
}

/** 182.26 → "182,26" (per i campi modificabili) */
export const qtyToInput = (n: number) => String(n).replace(".", ",");

const qtyFmt = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 3 });
/** 1094 → "1094", 12.5 → "12,5", −9 con il segno meno tipografico */
export const formatQty = (n: number) => qtyFmt.format(n).replace("-", "−");
export const formatAmount = (n: number, unit: StockUnit) => `${formatQty(n)} ${unit}`;

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const itemSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome").max(80, "Nome troppo lungo"),
  category: z.enum(STOCK_CATEGORIES, { error: "Categoria non valida" }),
  unit: z.enum(STOCK_UNITS, { error: "Unità non valida" }),
  uses: z.enum(STOCK_USES, { error: "Uso non valido" }),
  originalName: optionalText(120, "Nome originale troppo lungo"),
  supplier: optionalText(80, "Fornitore troppo lungo"),
  url: optionalText(500, "Link troppo lungo").refine(
    (v) => v === null || /^https?:\/\/\S+$/.test(v),
    "Il link deve iniziare con https://",
  ),
  note: optionalText(1000, "Nota troppo lunga"),
});

export type StockItemInput = z.output<typeof itemSchema>;

/** Modulo Nuovo elemento / Modifica. Nome originale, fornitore e link valgono solo per le fragranze. */
export function parseStockItemInput(data: Record<string, unknown>): Parsed<StockItemInput> {
  const r = itemSchema.safeParse({
    name: str(data.name),
    category: str(data.category),
    unit: str(data.unit),
    uses: str(data.uses),
    originalName: str(data.originalName),
    supplier: str(data.supplier),
    url: str(data.url),
    note: str(data.note),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  const v = r.data;
  if (v.category !== "fragranze") {
    return { ok: true, value: { ...v, originalName: null, supplier: null, url: null } };
  }
  // La formula conta la fragranza in grammi: una fragranza è sempre in g
  return { ok: true, value: { ...v, unit: "g" } };
}

export interface FormulaInput {
  fragranceQty: number;
  lines: { itemId: number; qty: number }[];
}

/** Formula di un tipo: grammi di fragranza per pezzo + righe; quantità vuota = riga tolta. */
export function parseFormulaInput(data: {
  fragranceQty: unknown;
  lines: { itemId: unknown; qty: unknown }[];
}): Parsed<FormulaInput> {
  const fragranceQty = parseQty(data.fragranceQty);
  if (fragranceQty === null) {
    return { ok: false, error: "Fragranza per pezzo: scrivi i grammi, per esempio 16,4." };
  }
  const lines: FormulaInput["lines"] = [];
  const seen = new Set<number>();
  for (const l of data.lines) {
    if (str(l.qty).trim() === "") continue;
    const qty = parseQty(l.qty);
    if (qty === null) return { ok: false, error: "Quantità non valida: usa per esempio 182,26." };
    const itemId = Number(l.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) return { ok: false, error: "Voce non valida." };
    if (seen.has(itemId)) {
      return { ok: false, error: "La stessa voce compare due volte nella formula." };
    }
    seen.add(itemId);
    lines.push({ itemId, qty });
  }
  return { ok: true, value: { fragranceQty, lines } };
}
