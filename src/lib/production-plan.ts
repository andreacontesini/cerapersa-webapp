import {
  isFragranceItem,
  type CostItem,
  type CostProduct,
  type Parsed,
  type RecipeLine,
} from "./costs";
import { fitsKind, type Fragrance } from "./fragrances";

/**
 * Produzione (Step 43): calcolatore, piano condiviso e consigli. Funzioni pure.
 * Quantità dalle formule per eccesso all'unità intera sul totale della voce; pezzi per difetto.
 */

const EPS = 1e-9;
/** Per eccesso all'unità intera, ignorando i resti della virgola mobile (3.0000000000000004 → 3). */
export const ceilUnit = (x: number) => Math.ceil(x - EPS);
const floorPieces = (stock: number, perPiece: number) =>
  stock <= 0 || perPiece <= 0 ? 0 : Math.floor(stock / perPiece + EPS);

export const MAX_PIECES = 9999;

export interface PlanRow {
  id: number;
  product_id: number;
  fragrance_id: number | null;
  qty: number;
}

export interface PlanData {
  products: readonly CostProduct[];
  recipe: readonly RecipeLine[];
  items: readonly CostItem[];
  fragrances: readonly Fragrance[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "it");

/** Grammi di fragranza per pezzo, o null se la formula non ha la riga fragranza. */
export function fragrancePerPiece(
  productId: number,
  recipe: readonly RecipeLine[],
  items: readonly CostItem[],
): number | null {
  const frag = new Set(items.filter(isFragranceItem).map((i) => i.id));
  const line = recipe.find(
    (l) => l.product_id === productId && l.item_id !== null && frag.has(l.item_id),
  );
  return line ? line.qty : null;
}

export const fragrancesFor = (product: CostProduct, fragrances: readonly Fragrance[]) =>
  fragrances.filter((f) => fitsKind(f.uses, product.kind)).sort(byName);

export interface ItemNeed {
  item: CostItem;
  need: number;
  /** Confezioni della voce che coprono il fabbisogno */
  packs: number;
}

export interface FragranceNeed {
  fragrance: Fragrance;
  need: number;
  stock: number;
  missing: number;
}

export interface Calculation {
  fragrance: FragranceNeed | null;
  items: ItemNeed[];
}

const itemNeed = (item: CostItem, raw: number): ItemNeed => {
  const need = ceilUnit(raw);
  return { item, need, packs: Math.ceil(need / item.pack_qty - EPS) };
};

const fragranceNeed = (fragrance: Fragrance, raw: number): FragranceNeed => {
  const need = ceilUnit(raw);
  const stock = fragrance.stock_g;
  return { fragrance, need, stock, missing: Math.max(0, ceilUnit(need - Math.max(0, stock))) };
};

/** Voci (fragranza esclusa) per pezzo di un prodotto. */
const otherLines = (productId: number, d: PlanData) => {
  const byId = new Map(d.items.map((i) => [i.id, i]));
  return d.recipe
    .filter((l) => l.product_id === productId && l.item_id !== null)
    .flatMap((l) => {
      const item = byId.get(l.item_id as number);
      return item && !isFragranceItem(item) ? [{ item, perPiece: l.qty }] : [];
    });
};

export function calculate(
  productId: number,
  fragranceId: number | null,
  qty: number,
  d: PlanData,
): Parsed<Calculation> {
  const product = d.products.find((p) => p.id === productId);
  if (!product || !d.recipe.some((l) => l.product_id === productId)) {
    return { ok: false, error: "Prodotto non trovato." };
  }
  const perPiece = fragrancePerPiece(productId, d.recipe, d.items);
  let fragrance: FragranceNeed | null = null;
  if (perPiece !== null) {
    if (fragranceId === null) return { ok: false, error: "Scegli la fragranza." };
    const f = d.fragrances.find((x) => x.id === fragranceId);
    if (!f) return { ok: false, error: "Fragranza non trovata." };
    if (!fitsKind(f.uses, product.kind)) {
      return { ok: false, error: `${f.name} non è adatta a ${product.name}.` };
    }
    fragrance = fragranceNeed(f, perPiece * qty);
  }
  const items = otherLines(productId, d)
    .map((l) => itemNeed(l.item, l.perPiece * qty))
    .sort((a, b) => byName(a.item, b.item));
  return { ok: true, value: { fragrance, items } };
}

export interface PlanSummary {
  fragrances: FragranceNeed[];
  items: ItemNeed[];
  errors: string[];
}

/** Somma delle righe del piano: per le fragranze quanto manca, per il resto il totale. */
export function planSummary(rows: readonly PlanRow[], d: PlanData): PlanSummary {
  const fragranceRaw = new Map<number, number>();
  const itemRaw = new Map<number, { item: CostItem; raw: number }>();
  const errors: string[] = [];
  const missingProduct = "Una riga del piano usa un prodotto che non esiste più.";
  for (const r of rows) {
    const product = d.products.find((p) => p.id === r.product_id);
    if (!product) {
      if (!errors.includes(missingProduct)) errors.push(missingProduct);
      continue;
    }
    const perPiece = fragrancePerPiece(product.id, d.recipe, d.items);
    if (perPiece !== null) {
      const f =
        r.fragrance_id === null ? undefined : d.fragrances.find((x) => x.id === r.fragrance_id);
      if (!f) {
        errors.push(`${product.name}: fragranza eliminata, scegline un'altra.`);
        continue;
      }
      fragranceRaw.set(f.id, (fragranceRaw.get(f.id) ?? 0) + perPiece * r.qty);
    }
    for (const l of otherLines(product.id, d)) {
      const t = itemRaw.get(l.item.id) ?? { item: l.item, raw: 0 };
      t.raw += l.perPiece * r.qty;
      itemRaw.set(l.item.id, t);
    }
  }
  return {
    fragrances: [...fragranceRaw]
      .map(([id, raw]) =>
        fragranceNeed(
          d.fragrances.find((f) => f.id === id)!,
          raw,
        ),
      )
      .sort((a, b) => byName(a.fragrance, b.fragrance)),
    items: [...itemRaw.values()]
      .map((t) => itemNeed(t.item, t.raw))
      .sort((a, b) => byName(a.item, b.item)),
    errors,
  };
}

export interface CanMakeRow {
  fragrance: Fragrance;
  product: CostProduct;
  pieces: number;
}

/** Prodotti compatibili con la fragranza che hanno la riga fragranza, con i grammi per pezzo. */
const compatible = (f: Fragrance, d: PlanData) =>
  d.products.flatMap((p) => {
    const perPiece = fragrancePerPiece(p.id, d.recipe, d.items);
    return perPiece !== null && fitsKind(f.uses, p.kind) ? [{ product: p, perPiece }] : [];
  });

/** Consiglio A: pezzi che si fanno con la giacenza di ogni fragranza (conta solo la fragranza). */
export function whatYouCanMake(d: PlanData): CanMakeRow[] {
  return d.fragrances
    .filter((f) => f.stock_g > 0)
    .flatMap((f) =>
      compatible(f, d).map((c) => ({
        fragrance: f,
        product: c.product,
        pieces: floorPieces(f.stock_g, c.perPiece),
      })),
    )
    .filter((r) => r.pieces > 0)
    .sort(
      (a, b) =>
        b.pieces - a.pieces || byName(a.fragrance, b.fragrance) || byName(a.product, b.product),
    );
}

/** Consiglio B: fondi che bastano per meno di 4 pezzi del prodotto che ne usa meno. */
export function leftovers(d: PlanData): CanMakeRow[] {
  return d.fragrances
    .filter((f) => f.stock_g > 0)
    .flatMap((f) => {
      const best = compatible(f, d).sort((a, b) => a.perPiece - b.perPiece)[0];
      if (!best) return [];
      const pieces = floorPieces(f.stock_g, best.perPiece);
      return pieces < 4 ? [{ fragrance: f, product: best.product, pieces }] : [];
    })
    .sort((a, b) => a.pieces - b.pieces || byName(a.fragrance, b.fragrance));
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** Prodotto, fragranza facoltativa e pezzi interi (1–9999) dal calcolatore. */
export function parsePlanInput(data: {
  productId: unknown;
  fragranceId: unknown;
  qty: unknown;
}): Parsed<{ productId: number; fragranceId: number | null; qty: number }> {
  const productId = Number(data.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return { ok: false, error: "Scegli il prodotto." };
  }
  const f = str(data.fragranceId).trim();
  const fragranceId = f === "" ? null : Number(f);
  if (fragranceId !== null && (!Number.isInteger(fragranceId) || fragranceId <= 0)) {
    return { ok: false, error: "Fragranza non valida." };
  }
  const q = str(data.qty).trim();
  if (!/^\d{1,4}$/.test(q) || Number(q) < 1 || Number(q) > MAX_PIECES) {
    return { ok: false, error: `Pezzi: un numero intero da 1 a ${MAX_PIECES}.` };
  }
  return { ok: true, value: { productId, fragranceId, qty: Number(q) } };
}
