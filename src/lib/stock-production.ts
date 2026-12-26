import {
  fitsKind,
  KIND_TITLES,
  PRODUCTION_KINDS,
  type FormulaLine,
  type Parsed,
  type PlanRow,
  type ProductionKind,
  type StockCategory,
  type StockItem,
} from "./stock";

/**
 * Produzione (Step 44): fabbisogno dalla formula, cosa si può realizzare con il magazzino e lista
 * della spesa. Funzioni pure. Quantità per eccesso all'unità intera, pezzi per difetto.
 */

const EPS = 1e-9;
/** Per eccesso, ignorando i resti della virgola mobile (98.39999999 → 99, 3.0000000000000004 → 3). */
export const ceilUnit = (x: number) => Math.ceil(x - EPS);
const floorPieces = (stock: number, perPiece: number) =>
  stock <= 0 || perPiece <= 0 ? 0 : Math.floor(stock / perPiece + EPS);
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "it");

const OF_KIND: Record<ProductionKind, string> = { candela: "delle candele", spray: "degli spray" };
const FOR_KIND: Record<ProductionKind, string> = { candela: "le candele", spray: "gli spray" };

export interface StockData {
  items: readonly StockItem[];
  formula: readonly FormulaLine[];
  plan: readonly PlanRow[];
}

/** Grammi di fragranza per pezzo (null se manca la riga) e materie della formula, per nome. */
export function formulaOf(kind: ProductionKind, d: Pick<StockData, "items" | "formula">) {
  const byId = new Map(d.items.map((i) => [i.id, i]));
  const own = d.formula.filter((l) => l.kind === kind);
  const fragranceQty = own.find((l) => l.item_id === null)?.qty ?? null;
  const lines = own
    .flatMap((l) => {
      const item = l.item_id === null ? undefined : byId.get(l.item_id);
      return item ? [{ item, qty: l.qty }] : [];
    })
    .sort((a, b) => byName(a.item, b.item));
  return { fragranceQty, lines };
}

export const fragrancesFor = (kind: ProductionKind, items: readonly StockItem[]) =>
  items.filter((i) => i.category === "fragranze" && fitsKind(i.uses, kind)).sort(byName);

export interface Need {
  item: StockItem;
  /** Quantità esatta (per scalare il magazzino) */
  raw: number;
  /** Quantità da mostrare, per eccesso */
  need: number;
  stock: number;
  /** Quanto manca, per eccesso (0 se basta) */
  missing: number;
}

const toNeed = (item: StockItem, raw: number): Need => {
  const stock = Math.max(0, item.stock_qty);
  return {
    item,
    raw,
    need: ceilUnit(raw),
    stock: item.stock_qty,
    missing: raw > stock + EPS ? ceilUnit(raw - stock) : 0,
  };
};

/** Cosa serve per qty pezzi con quella fragranza: la fragranza per prima, poi le materie. */
export function needsFor(
  kind: ProductionKind,
  fragranceId: number,
  qty: number,
  d: Pick<StockData, "items" | "formula">,
): Parsed<Need[]> {
  const f = formulaOf(kind, d);
  if (f.fragranceQty === null) {
    return { ok: false, error: `La formula ${OF_KIND[kind]} non ha la riga Fragranza.` };
  }
  const frag = d.items.find((i) => i.id === fragranceId && i.category === "fragranze");
  if (!frag) return { ok: false, error: "Fragranza non trovata." };
  if (!fitsKind(frag.uses, kind)) {
    return { ok: false, error: `${frag.name} non è segnata per ${FOR_KIND[kind]}.` };
  }
  return {
    ok: true,
    value: [toNeed(frag, f.fragranceQty * qty), ...f.lines.map((l) => toNeed(l.item, l.qty * qty))],
  };
}

export const shortages = (needs: readonly Need[]) => needs.filter((n) => n.missing > 0);

export interface CanMakeRow {
  fragrance: StockItem;
  pieces: number;
  /** La materia (o la fragranza) che finisce prima */
  limit: StockItem;
}

/**
 * Per ogni fragranza del tipo con giacenza: pezzi possibili con tutto il magazzino e chi limita
 * (a parità la fragranza). Le fragranze che non bastano per un pezzo sono fondi da finire.
 */
export function canMake(
  kind: ProductionKind,
  d: Pick<StockData, "items" | "formula">,
): { rows: CanMakeRow[]; leftovers: StockItem[] } {
  const f = formulaOf(kind, d);
  if (f.fragranceQty === null) return { rows: [], leftovers: [] };
  const rows: CanMakeRow[] = [];
  const leftovers: StockItem[] = [];
  for (const fragrance of fragrancesFor(kind, d.items)) {
    if (fragrance.stock_qty <= 0) continue;
    let pieces = floorPieces(fragrance.stock_qty, f.fragranceQty);
    if (pieces === 0) {
      leftovers.push(fragrance);
      continue;
    }
    let limit = fragrance;
    for (const l of f.lines) {
      const p = floorPieces(l.item.stock_qty, l.qty);
      if (p < pieces) {
        pieces = p;
        limit = l.item;
      }
    }
    rows.push({ fragrance, pieces, limit });
  }
  rows.sort((a, b) => b.pieces - a.pieces || byName(a.fragrance, b.fragrance));
  return { rows, leftovers };
}

export interface ShoppingGroup {
  category: StockCategory;
  needs: Need[];
}

const GROUP_ORDER: StockCategory[] = ["fragranze", "ingredienti", "accessori"];

/** Quanto serve a tutta la produzione in programma (candele e spray), per materia. */
function planNeeds(d: StockData) {
  const raw = new Map<number, { item: StockItem; raw: number }>();
  const errors: string[] = [];
  for (const kind of PRODUCTION_KINDS) {
    for (const r of d.plan.filter((p) => p.kind === kind)) {
      const n = needsFor(kind, r.fragrance_id, r.qty, d);
      if (!n.ok) {
        const msg = `${KIND_TITLES[kind]}: ${n.error}`;
        if (!errors.includes(msg)) errors.push(msg);
        continue;
      }
      for (const x of n.value) {
        const t = raw.get(x.item.id) ?? { item: x.item, raw: 0 };
        t.raw += x.raw;
        raw.set(x.item.id, t);
      }
    }
  }
  return { raw, errors };
}

/**
 * Magazzino disponibile per nuova produzione: la giacenza meno quello che la produzione in
 * programma userà (mai sotto zero). reserved = quanto è impegnato, per materia.
 */
export function withPlanReserved(d: StockData): {
  data: StockData;
  reserved: Map<number, number>;
} {
  const { raw } = planNeeds(d);
  const reserved = new Map([...raw].map(([id, t]) => [id, t.raw]));
  if (reserved.size === 0) return { data: d, reserved };
  const items = d.items.map((i) => {
    const r = reserved.get(i.id);
    return r ? { ...i, stock_qty: Math.max(0, i.stock_qty - r) } : i;
  });
  return { data: { ...d, items }, reserved };
}

/** Tutto quello che serve alla produzione, sommato per materia, con quanto manca. */
export function shoppingList(d: StockData): { groups: ShoppingGroup[]; errors: string[] } {
  const { raw, errors } = planNeeds(d);
  const needs = [...raw.values()].map((t) => toNeed(t.item, t.raw));
  return {
    groups: GROUP_ORDER.map((category) => ({
      category,
      needs: needs
        .filter((n) => n.item.category === category)
        .sort((a, b) => byName(a.item, b.item)),
    })).filter((g) => g.needs.length > 0),
    errors,
  };
}

/** Da comprare: solo le materie che mancano (gruppi senza mancanze tolti); enough = quelle che bastano. */
export function toBuy(groups: readonly ShoppingGroup[]): {
  groups: ShoppingGroup[];
  enough: Need[];
} {
  return {
    groups: groups
      .map((g) => ({ ...g, needs: g.needs.filter((n) => n.missing > 0) }))
      .filter((g) => g.needs.length > 0),
    enough: groups.flatMap((g) => g.needs.filter((n) => n.missing === 0)),
  };
}

/** Pezzi in programma per tipo. */
export function planTotals(plan: readonly PlanRow[]): Record<ProductionKind, number> {
  const t: Record<ProductionKind, number> = { candela: 0, spray: 0 };
  for (const r of plan) t[r.kind] += r.qty;
  return t;
}
