import { z } from "zod";
import {
  CATEGORY_DEFAULT_UNIT,
  CATEGORY_LABELS,
  GENERIC_CATEGORIES,
  MATERIAL_CATEGORIES,
  type MaterialCategory,
} from "./material-categories";
import { parseEuroInput } from "./money";

/**
 * Costi di produzione e prezzi consigliati (Step 31).
 * Importi in centesimi IVA inclusa: senza P.IVA e in forfettario l'IVA sugli acquisti non si
 * recupera e sulle vendite non si applica, quindi il ricavo è il prezzo pieno.
 */

export const COST_UNITS = ["g", "ml", "pz", "stick"] as const;
export type CostUnit = (typeof COST_UNITS)[number];

export const UNIT_LABELS: Record<CostUnit, string> = {
  g: "g",
  ml: "ml",
  pz: "pz",
  stick: "stick",
};

export interface CostItem {
  id: number;
  code: string | null;
  name: string;
  unit: CostUnit;
  pack_qty: number;
  pack_price_cents: number;
  supplier: string | null;
  url: string | null;
  note: string | null;
  /** Categoria della materia prima (Step 42) */
  category: MaterialCategory;
  /** Giacenza nell'unità della voce; può essere negativa dopo una produzione forzata */
  stock_qty: number;
  updated_at: string;
  updated_by: number | null;
  updated_by_name?: string | null;
}

export interface CostProduct {
  id: number;
  code: string | null;
  name: string;
  description: string | null;
  sale_price_cents: number;
  sort: number;
  updated_at: string;
  updated_by: number | null;
}

/** Riga di formula: una voce precisa oppure una categoria (es. la fragranza scelta in produzione). */
export interface RecipeLine {
  product_id: number;
  item_id: number | null;
  category: MaterialCategory | null;
  qty: number;
}

export type Regime = "privato" | "forfettario";

export interface CostSettings {
  regime: Regime;
  coefficient_pct: number;
  tax_pct: number;
  contributions_pct: number;
  /** Margine del prezzo consigliato */
  target_margin_pct: number;
  /** Margine sotto cui non scendere in promozione */
  promo_margin_pct: number;
}

/** Costo di una unità (g, ml, pezzo, stick) in centesimi, con i decimali. */
export const unitCostCents = (item: Pick<CostItem, "pack_qty" | "pack_price_cents">) =>
  item.pack_price_cents / item.pack_qty;

/** Costo di una riga della ricetta, arrotondato al centesimo. */
export const lineCostCents = (item: Pick<CostItem, "pack_qty" | "pack_price_cents">, qty: number) =>
  Math.round(unitCostCents(item) * qty);

export type CategoryCost =
  | { ok: true; unit: CostUnit; unitCostCents: number; count: number }
  | { ok: false; reason: "empty" | "mixed-units"; unit: CostUnit };

/**
 * Costo per unità di una riga generica (Step 42): media delle voci della categoria con un prezzo.
 * Le voci devono avere tutte la stessa unità, altrimenti la media non ha senso.
 */
export function categoryCost(items: readonly CostItem[], category: MaterialCategory): CategoryCost {
  const inCat = items.filter((i) => i.category === category);
  const fallback = CATEGORY_DEFAULT_UNIT[category];
  if (inCat.length === 0) return { ok: false, reason: "empty", unit: fallback };
  if (new Set(inCat.map((i) => i.unit)).size > 1) {
    return { ok: false, reason: "mixed-units", unit: fallback };
  }
  const priced = inCat.filter((i) => i.pack_price_cents > 0);
  const total = priced.reduce((sum, i) => sum + unitCostCents(i), 0);
  return {
    ok: true,
    unit: inCat[0].unit,
    unitCostCents: priced.length > 0 ? total / priced.length : 0,
    count: priced.length,
  };
}

/**
 * Quota del prezzo che va in tasse e contributi nel forfettario.
 * Reddito = prezzo × coefficiente; i contributi si calcolano sul reddito e si deducono
 * prima dell'imposta sostitutiva. Il minimo fisso INPS non c'è: non dipende dai pezzi venduti.
 */
export function forfettarioShare(
  s: Pick<CostSettings, "coefficient_pct" | "tax_pct" | "contributions_pct">,
): number {
  const coef = s.coefficient_pct / 100;
  const contrib = s.contributions_pct / 100;
  const tax = s.tax_pct / 100;
  return coef * (contrib + tax * (1 - contrib));
}

export const regimeShare = (s: CostSettings, regime: Regime = s.regime) =>
  regime === "forfettario" ? forfettarioShare(s) : 0;

export interface Scenario {
  /** Tasse e contributi stimati per pezzo */
  taxCents: number;
  /** Quello che resta: prezzo − costo − tasse */
  netCents: number;
  /** Margine sul prezzo, in percentuale (una cifra decimale) */
  marginPct: number;
}

export function scenario(priceCents: number, costCents: number, share: number): Scenario {
  const taxCents = Math.round(priceCents * share);
  const netCents = priceCents - costCents - taxCents;
  const marginPct = priceCents > 0 ? Math.round((netCents / priceCents) * 1000) / 10 : 0;
  return { taxCents, netCents, marginPct };
}

/** Passo di arrotondamento dei prezzi proposti: 50 centesimi. */
export const PRICE_STEP_CENTS = 50;

/**
 * Prezzo più basso (a passi di 50 centesimi, arrotondato in su) con cui il margine arriva
 * almeno a marginPct. null se non è raggiungibile (tasse + margine ≥ 100%).
 */
export function priceForMarginCents(
  costCents: number,
  share: number,
  marginPct: number,
): number | null {
  const room = 1 - share - marginPct / 100;
  if (room <= 0) return null;
  const exact = costCents / room;
  let price = Math.max(PRICE_STEP_CENTS, Math.ceil(exact / PRICE_STEP_CENTS) * PRICE_STEP_CENTS);
  // l'arrotondamento delle tasse al centesimo può lasciare il margine appena sotto
  while (scenario(price, costCents, share).marginPct < marginPct) price += PRICE_STEP_CENTS;
  return price;
}

/** Prezzo sotto cui si va in perdita (costo + tasse), al centesimo. */
export function breakEvenCents(costCents: number, share: number): number {
  return share < 1 ? Math.ceil(costCents / (1 - share)) : Infinity;
}

export interface AnalyzedLine {
  /** "i:<id>" per una voce, "c:<categoria>" per una riga generica */
  key: string;
  itemId: number | null;
  category: MaterialCategory | null;
  name: string;
  unit: CostUnit;
  qty: number;
  costCents: number;
  /** Peso sul costo totale, in percentuale intera */
  sharePct: number;
  /** Costo non calcolabile o incompleto (riga generica) */
  warning: string | null;
}

export interface ProductAnalysis {
  product: CostProduct;
  lines: AnalyzedLine[];
  costCents: number;
  /** Senza P.IVA: nessuna tassa per pezzo */
  today: Scenario;
  forfettario: Scenario;
  /** Il regime scelto per consigli e avvisi */
  current: Scenario;
  /**
   * ok: margine almeno quello consigliato; low: tra il margine delle promozioni e quello
   * consigliato; too-low: sotto il margine delle promozioni
   */
  status: PriceStatus;
  /** Prezzo consigliato (margine consigliato); null se non raggiungibile */
  recommendedCents: number | null;
  /** Prezzo più basso in promozione (margine delle promozioni); null se non raggiungibile */
  promoFloorCents: number | null;
  /** Sconto massimo sul prezzo attuale, in percentuale intera (0 se già al minimo o sotto) */
  maxDiscountPct: number | null;
  breakEvenCents: number;
  /** La voce che pesa di più sul costo */
  biggest: AnalyzedLine | null;
}

export type PriceStatus = "ok" | "low" | "too-low";

/** Sconto massimo, arrotondato per difetto, per non scendere sotto il prezzo minimo. */
export function maxDiscountPct(priceCents: number, floorCents: number): number {
  if (floorCents >= priceCents) return 0;
  return Math.floor(((priceCents - floorCents) / priceCents) * 100);
}

export function analyzeProduct(
  product: CostProduct,
  recipe: readonly RecipeLine[],
  items: readonly CostItem[],
  settings: CostSettings,
): ProductAnalysis {
  const byId = new Map(items.map((i) => [i.id, i]));
  const raw = recipe
    .filter((l) => l.product_id === product.id)
    .flatMap((l): Omit<AnalyzedLine, "sharePct">[] => {
      if (l.item_id !== null) {
        const item = byId.get(l.item_id);
        if (!item) return [];
        return [
          {
            key: `i:${item.id}`,
            itemId: item.id,
            category: null,
            name: item.name,
            unit: item.unit,
            qty: l.qty,
            costCents: lineCostCents(item, l.qty),
            warning: null,
          },
        ];
      }
      if (l.category === null) return [];
      const label = CATEGORY_LABELS[l.category];
      const c = categoryCost(items, l.category);
      const base = { key: `c:${l.category}`, itemId: null, category: l.category, qty: l.qty };
      if (!c.ok) {
        return [
          {
            ...base,
            name: label,
            unit: c.unit,
            costCents: 0,
            warning:
              c.reason === "empty"
                ? `Nessuna voce in «${label}»: costo non calcolato.`
                : `Le voci di «${label}» hanno unità diverse: costo non calcolato.`,
          },
        ];
      }
      return [
        {
          ...base,
          name: c.count > 0 ? `${label} (media di ${c.count})` : label,
          unit: c.unit,
          costCents: Math.round(c.unitCostCents * l.qty),
          warning: c.count === 0 ? `Nessun prezzo in «${label}»: costo non calcolato.` : null,
        },
      ];
    });
  const costCents = raw.reduce((s, l) => s + l.costCents, 0);
  const lines: AnalyzedLine[] = raw
    .map((l) => ({
      ...l,
      sharePct: costCents > 0 ? Math.round((l.costCents / costCents) * 100) : 0,
    }))
    .sort((a, b) => b.costCents - a.costCents || a.name.localeCompare(b.name, "it"));
  const share = regimeShare(settings);
  const price = product.sale_price_cents;
  const current = scenario(price, costCents, share);
  const status: PriceStatus =
    current.marginPct >= settings.target_margin_pct
      ? "ok"
      : current.marginPct >= settings.promo_margin_pct
        ? "low"
        : "too-low";
  const promoFloorCents = priceForMarginCents(costCents, share, settings.promo_margin_pct);
  return {
    product,
    lines,
    costCents,
    today: scenario(price, costCents, 0),
    forfettario: scenario(price, costCents, forfettarioShare(settings)),
    current,
    status,
    recommendedCents: priceForMarginCents(costCents, share, settings.target_margin_pct),
    promoFloorCents,
    maxDiscountPct: promoFloorCents === null ? null : maxDiscountPct(price, promoFloorCents),
    breakEvenCents: breakEvenCents(costCents, share),
    biggest: lines[0] ?? null,
  };
}

/** Quantità scritta a mano ("182,26", "3") → numero positivo con al massimo 3 decimali. */
export function parseQty(text: string): number | null {
  const v = text.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(v)) return null;
  const n = Number(v);
  return n > 0 ? n : null;
}

/** Percentuale scritta a mano ("67", "15,5") → numero tra min e max, o null. */
export function parsePercent(text: string, min: number, max: number): number | null {
  const v = text.trim().replace("%", "").trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
}

/** Numero per un campo modificabile: 182.26 → "182,26" */
export const qtyToInput = (n: number) => String(n).replace(".", ",");

/** Numero da mostrare: 182.26 → "182,26", 3 → "3" */
const qtyFmt = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 3 });
export const formatQty = (n: number) => qtyFmt.format(n);

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const itemSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome della voce").max(80, "Nome troppo lungo"),
  category: z.enum(MATERIAL_CATEGORIES, { error: "Categoria non valida" }),
  unit: z.enum(COST_UNITS, { error: "Unità non valida" }),
  packQty: z.string(),
  packPrice: z.string(),
  supplier: optionalText(80, "Fornitore troppo lungo"),
  url: optionalText(500, "Link troppo lungo").refine(
    (v) => v === null || /^https?:\/\/\S+$/.test(v),
    "Il link deve iniziare con https://",
  ),
  note: optionalText(1000, "Nota troppo lunga"),
});

export interface CostItemInput {
  name: string;
  category: MaterialCategory;
  unit: CostUnit;
  packQty: number;
  packPriceCents: number;
  supplier: string | null;
  url: string | null;
  note: string | null;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** Valida il modulo di una voce di costo. */
export function parseCostItemInput(data: Record<string, unknown>): Parsed<CostItemInput> {
  const r = itemSchema.safeParse({
    name: str(data.name),
    category: str(data.category),
    unit: str(data.unit),
    packQty: str(data.packQty),
    packPrice: str(data.packPrice),
    supplier: str(data.supplier),
    url: str(data.url),
    note: str(data.note),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  const packQty = parseQty(r.data.packQty);
  if (packQty === null) return { ok: false, error: "Quantità della confezione non valida." };
  const packPriceCents = parseEuroInput(r.data.packPrice);
  if (packPriceCents === null) {
    return { ok: false, error: "Prezzo della confezione non valido: usa per esempio 37,97." };
  }
  const { name, category, unit, supplier, url, note } = r.data;
  return {
    ok: true,
    value: { name, category, unit, packQty, packPriceCents, supplier, url, note },
  };
}

export type FormulaLine =
  | { itemId: number; category: null; qty: number }
  | { itemId: null; category: MaterialCategory; qty: number };

export interface FormulaInput {
  name: string;
  description: string | null;
  lines: FormulaLine[];
}

export interface CostProductHead {
  name: string;
  description: string | null;
  salePriceCents: number;
}

/** Nuova formula: testata con prezzo + righe. */
export type CostProductInput = CostProductHead & { lines: FormulaLine[] };

const productHeadSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome del prodotto").max(60, "Nome troppo lungo"),
  description: optionalText(160, "Descrizione troppo lunga"),
});

/** Nome, descrizione e prezzo di vendita (pagina Margini e creazione della formula). */
export function parseCostProductHead(data: {
  name: unknown;
  description: unknown;
  price: unknown;
}): Parsed<CostProductHead> {
  const head = productHeadSchema.safeParse({
    name: str(data.name),
    description: str(data.description),
  });
  if (!head.success) return { ok: false, error: head.error.issues[0].message };
  const salePriceCents = parseEuroInput(str(data.price));
  if (salePriceCents === null || salePriceCents <= 0) {
    return { ok: false, error: "Prezzo di vendita non valido: usa per esempio 24,00." };
  }
  return { ok: true, value: { ...head.data, salePriceCents } };
}

/** Nome, descrizione e righe di una formula. Righe con quantità vuota = riga tolta. */
export function parseFormulaInput(data: {
  name: unknown;
  description: unknown;
  lines: { itemId?: unknown; category?: unknown; qty: unknown }[];
}): Parsed<FormulaInput> {
  const head = productHeadSchema.safeParse({
    name: str(data.name),
    description: str(data.description),
  });
  if (!head.success) return { ok: false, error: head.error.issues[0].message };
  const lines: FormulaLine[] = [];
  const seen = new Set<string>();
  for (const l of data.lines) {
    if (str(l.qty).trim() === "") continue;
    const qty = parseQty(str(l.qty));
    if (qty === null) return { ok: false, error: "Quantità non valida: usa per esempio 182,26." };
    let line: FormulaLine;
    if (str(l.category) !== "") {
      const category = str(l.category);
      if (!(GENERIC_CATEGORIES as readonly string[]).includes(category)) {
        return { ok: false, error: "Riga generica non valida." };
      }
      line = { itemId: null, category: category as MaterialCategory, qty };
    } else {
      const itemId = Number(l.itemId);
      if (!Number.isInteger(itemId) || itemId <= 0) return { ok: false, error: "Voce non valida." };
      line = { itemId, category: null, qty };
    }
    const key = line.itemId !== null ? `i:${line.itemId}` : `c:${line.category}`;
    if (seen.has(key)) {
      return { ok: false, error: "La stessa voce compare due volte nella formula." };
    }
    seen.add(key);
    lines.push(line);
  }
  if (lines.length === 0) return { ok: false, error: "La formula deve avere almeno una riga." };
  return { ok: true, value: { ...head.data, lines } };
}

/** Valida le impostazioni di tasse e avvisi. */
export function parseCostSettingsInput(data: Record<string, unknown>): Parsed<CostSettings> {
  const regime = str(data.regime);
  if (regime !== "privato" && regime !== "forfettario") {
    return { ok: false, error: "Regime non valido." };
  }
  const coefficient_pct = parsePercent(str(data.coefficient), 1, 100);
  if (coefficient_pct === null) return { ok: false, error: "Coefficiente: da 1 a 100%." };
  const tax_pct = parsePercent(str(data.tax), 0, 100);
  if (tax_pct === null) return { ok: false, error: "Imposta: da 0 a 100%." };
  const contributions_pct = parsePercent(str(data.contributions), 0, 100);
  if (contributions_pct === null) return { ok: false, error: "Contributi: da 0 a 100%." };
  const target_margin_pct = parsePercent(str(data.targetMargin), 1, 95);
  if (target_margin_pct === null) return { ok: false, error: "Margine consigliato: da 1 a 95%." };
  const promo_margin_pct = parsePercent(str(data.promoMargin), 0, 95);
  if (promo_margin_pct === null) return { ok: false, error: "Margine in promozione: da 0 a 95%." };
  if (promo_margin_pct > target_margin_pct) {
    return {
      ok: false,
      error: "Il margine in promozione non può superare quello del prezzo consigliato.",
    };
  }
  return {
    ok: true,
    value: {
      regime,
      coefficient_pct,
      tax_pct,
      contributions_pct,
      target_margin_pct,
      promo_margin_pct,
    },
  };
}
