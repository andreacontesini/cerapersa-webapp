import {
  categoryCost,
  parseQty,
  type CostItem,
  type CostProduct,
  type Parsed,
  type RecipeLine,
} from "./costs";

/**
 * Produzione e materie prime (Step 42): calcoli puri.
 * Le quantità ricavate dalle formule si arrotondano per eccesso all'unità intera (meglio che
 * avanzi un po' di fragranza), i pezzi realizzabili per difetto.
 */

const EPS = 1e-9;

/** Per eccesso all'unità intera, ignorando i resti della virgola mobile (3.0000000000000004 → 3). */
export const ceilUnit = (x: number) => Math.ceil(x - EPS);

/** Giacenze e movimenti a 3 decimali al massimo. */
export const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** Quantità di una voce per `qty` pezzi, per eccesso. */
export const totalFor = (perPiece: number, qty: number) => ceilUnit(perPiece * qty);

export interface Need {
  item: CostItem;
  perPiece: number;
}

/** La formula ha la riga generica della fragranza (si sceglie in produzione)? */
export const needsFragrance = (productId: number, recipe: readonly RecipeLine[]) =>
  recipe.some((l) => l.product_id === productId && l.category === "fragranza");

/** Voci e quantità per pezzo di una formula, con la riga fragranza risolta nella fragranza scelta. */
export function formulaNeeds(
  productId: number,
  recipe: readonly RecipeLine[],
  items: readonly CostItem[],
  fragranceId: number | null,
): Parsed<Need[]> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const lines = recipe.filter((l) => l.product_id === productId);
  if (lines.length === 0) return { ok: false, error: "La formula non ha righe." };
  const merged = new Map<number, Need>();
  const add = (item: CostItem, perPiece: number) => {
    const m = merged.get(item.id);
    if (m) m.perPiece += perPiece;
    else merged.set(item.id, { item, perPiece });
  };
  for (const l of lines) {
    if (l.item_id !== null) {
      const item = byId.get(l.item_id);
      if (!item) return { ok: false, error: "Una voce della formula non esiste più." };
      add(item, l.qty);
      continue;
    }
    if (l.category !== "fragranza") return { ok: false, error: "Riga generica non gestita." };
    const c = categoryCost(items, "fragranza");
    if (!c.ok && c.reason === "mixed-units") {
      return { ok: false, error: "Le fragranze hanno unità diverse: usa la stessa per tutte." };
    }
    if (fragranceId === null) return { ok: false, error: "Scegli la fragranza." };
    const f = byId.get(fragranceId);
    if (!f || f.category !== "fragranza") return { ok: false, error: "Fragranza non valida." };
    add(f, l.qty);
  }
  return { ok: true, value: [...merged.values()] };
}

/** Pezzi realizzabili con le giacenze: per difetto, e la voce che finisce per prima. */
export function maxPieces(needs: Need[]): { pieces: number; limiting: Need | null } {
  let pieces = Infinity;
  let limiting: Need | null = null;
  for (const n of needs) {
    const stock = n.item.stock_qty;
    let p = stock <= 0 ? 0 : Math.floor(stock / n.perPiece + EPS);
    // con il consumo arrotondato per eccesso l'ultimo pezzo potrebbe non bastare
    while (p > 0 && totalFor(n.perPiece, p) > stock + EPS) p--;
    if (p < pieces) {
      pieces = p;
      limiting = n;
    }
  }
  return { pieces: pieces === Infinity ? 0 : pieces, limiting };
}

export interface ProducibleRow {
  productId: number;
  productName: string;
  fragrance: CostItem | null;
  pieces: number;
  limitingName: string | null;
  /** Per le formule con fragranza: pezzi possibili contando solo le altre voci */
  piecesWithoutFragrance: number | null;
  /** La voce (fragranza esclusa) che finisce per prima */
  limitingWithoutFragrance: string | null;
  error: string | null;
}

const byName = (a: CostItem, b: CostItem) => a.name.localeCompare(b.name, "it");

/** "Quanto posso produrre": una riga per formula, o per formula × fragranza. */
export function producibleTable(
  products: readonly CostProduct[],
  recipe: readonly RecipeLine[],
  items: readonly CostItem[],
): ProducibleRow[] {
  const fragrances = items.filter((i) => i.category === "fragranza").sort(byName);
  const byId = new Map(items.map((i) => [i.id, i]));
  const rows: ProducibleRow[] = [];
  for (const p of products) {
    if (!recipe.some((l) => l.product_id === p.id)) continue;
    const base = { productId: p.id, productName: p.name };
    const row = (
      fragrance: CostItem | null,
      r: Parsed<Need[]>,
      without: { pieces: number; limiting: string | null } | null,
    ): ProducibleRow => {
      const w = {
        piecesWithoutFragrance: without?.pieces ?? null,
        limitingWithoutFragrance: without?.limiting ?? null,
      };
      if (!r.ok) {
        return { ...base, fragrance, pieces: 0, limitingName: null, ...w, error: r.error };
      }
      const m = maxPieces(r.value);
      return {
        ...base,
        fragrance,
        pieces: m.pieces,
        limitingName: m.limiting?.item.name ?? null,
        ...w,
        error: null,
      };
    };
    if (!needsFragrance(p.id, recipe)) {
      rows.push(row(null, formulaNeeds(p.id, recipe, items, null), null));
      continue;
    }
    if (fragrances.length === 0) {
      rows.push({
        ...base,
        fragrance: null,
        pieces: 0,
        limitingName: null,
        piecesWithoutFragrance: null,
        limitingWithoutFragrance: null,
        error: "Nessuna fragranza tra le materie prime.",
      });
      continue;
    }
    const others: Need[] = recipe
      .filter((l) => l.product_id === p.id && l.item_id !== null && byId.has(l.item_id))
      .map((l) => ({ item: byId.get(l.item_id!)!, perPiece: l.qty }));
    const o = others.length > 0 ? maxPieces(others) : null;
    const without = o ? { pieces: o.pieces, limiting: o.limiting?.item.name ?? null } : null;
    for (const f of fragrances) {
      rows.push(row(f, formulaNeeds(p.id, recipe, items, f.id), without));
    }
  }
  return rows;
}

export interface Shortage {
  item: CostItem;
  need: number;
  stock: number;
}

/** Voci che non bastano per `qty` pezzi. */
export const shortages = (needs: Need[], qty: number): Shortage[] =>
  needs
    .map((n) => ({ item: n.item, need: totalFor(n.perPiece, qty), stock: n.item.stock_qty }))
    .filter((s) => s.need > s.stock + EPS);

export interface PlanLine {
  productId: number;
  fragranceId: number | null;
  qty: number;
}

const MAX_PLAN_LINES = 50;
const MAX_PIECES = 10000;

/** Piano nell'indirizzo: "formula:fragranza:pezzi" separati da virgole ("7:3:20,8::5"). */
export const encodePlan = (lines: PlanLine[]) =>
  lines.map((l) => `${l.productId}:${l.fragranceId ?? ""}:${l.qty}`).join(",");

export function decodePlan(text: string | null | undefined): PlanLine[] {
  if (!text) return [];
  const out: PlanLine[] = [];
  for (const part of text.split(",").slice(0, MAX_PLAN_LINES)) {
    const m = /^(\d{1,9}):(\d{0,9}):(\d{1,5})$/.exec(part.trim());
    if (!m) continue;
    const qty = Number(m[3]);
    if (qty < 1 || qty > MAX_PIECES) continue;
    out.push({ productId: Number(m[1]), fragranceId: m[2] === "" ? null : Number(m[2]), qty });
  }
  return out;
}

export interface ShoppingRow {
  item: CostItem;
  /** Fabbisogno del piano, per eccesso */
  need: number;
  stock: number;
  missing: number;
  /** Confezioni da comprare, per eccesso */
  packs: number;
  costCents: number;
}

export interface SupplierGroup {
  supplier: string | null;
  rows: ShoppingRow[];
  totalCents: number;
}

export interface ShoppingList {
  groups: SupplierGroup[];
  /** Voci del piano già sufficienti */
  enough: ShoppingRow[];
  totalCents: number;
  errors: string[];
}

/** Lista della spesa: quanto manca per il piano, in confezioni, per fornitore. */
export function shoppingList(
  plan: PlanLine[],
  products: readonly CostProduct[],
  recipe: readonly RecipeLine[],
  items: readonly CostItem[],
): ShoppingList {
  const names = new Map(products.map((p) => [p.id, p.name]));
  const totals = new Map<number, { item: CostItem; need: number }>();
  const errors: string[] = [];
  for (const l of plan) {
    const name = names.get(l.productId);
    if (!name) {
      const msg = "Una riga del piano usa una formula che non esiste più: ignorata.";
      if (!errors.includes(msg)) errors.push(msg);
      continue;
    }
    const r = formulaNeeds(l.productId, recipe, items, l.fragranceId);
    if (!r.ok) {
      errors.push(`${name}: ${r.error}`);
      continue;
    }
    for (const n of r.value) {
      const t = totals.get(n.item.id) ?? { item: n.item, need: 0 };
      t.need += n.perPiece * l.qty;
      totals.set(n.item.id, t);
    }
  }
  const rows: ShoppingRow[] = [...totals.values()]
    .map(({ item, need: raw }) => {
      const need = ceilUnit(raw);
      const missing = Math.max(0, round3(need - Math.max(0, item.stock_qty)));
      const packs = missing > EPS ? Math.ceil(missing / item.pack_qty - EPS) : 0;
      return {
        item,
        need,
        stock: item.stock_qty,
        missing,
        packs,
        costCents: packs * item.pack_price_cents,
      };
    })
    .sort((a, b) => byName(a.item, b.item));
  const bySupplier = new Map<string | null, ShoppingRow[]>();
  for (const r of rows.filter((x) => x.packs > 0)) {
    const key = r.item.supplier?.trim() || null;
    bySupplier.set(key, [...(bySupplier.get(key) ?? []), r]);
  }
  const groups = [...bySupplier.entries()]
    .map(([supplier, rs]) => ({
      supplier,
      rows: rs,
      totalCents: rs.reduce((s, r) => s + r.costCents, 0),
    }))
    .sort((a, b) =>
      a.supplier === null
        ? 1
        : b.supplier === null
          ? -1
          : a.supplier.localeCompare(b.supplier, "it"),
    );
  return {
    groups,
    enough: rows.filter((r) => r.packs === 0),
    totalCents: groups.reduce((s, g) => s + g.totalCents, 0),
    errors,
  };
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const noteText = (v: unknown) => {
  const t = str(v).trim().slice(0, 200);
  return t === "" ? null : t;
};

/** Merce arrivata: in confezioni (predefinito) o nell'unità della voce. */
export function parseArrivalInput(
  data: { amount: unknown; mode: unknown; note: unknown },
  item: Pick<CostItem, "pack_qty">,
): Parsed<{ delta: number; note: string | null }> {
  const amount = parseQty(str(data.amount));
  if (amount === null) {
    return { ok: false, error: "Quantità non valida: usa per esempio 2 oppure 2,5." };
  }
  const delta = str(data.mode) === "units" ? amount : round3(amount * item.pack_qty);
  return { ok: true, value: { delta, note: noteText(data.note) } };
}

/** Giacenza contata (zero ammesso). */
export function parseCountInput(data: {
  counted: unknown;
  note: unknown;
}): Parsed<{ counted: number; note: string | null }> {
  const t = str(data.counted).trim();
  const counted = /^0+([,.]0{1,3})?$/.test(t) ? 0 : parseQty(t);
  if (counted === null) {
    return { ok: false, error: "Giacenza non valida: usa per esempio 1250 o 0." };
  }
  return { ok: true, value: { counted, note: noteText(data.note) } };
}

/** Materia prima usata per altro (fuori dalle formule): quantità da togliere. */
export function parseUseInput(data: {
  amount: unknown;
  note: unknown;
}): Parsed<{ amount: number; note: string | null }> {
  const amount = parseQty(str(data.amount));
  if (amount === null) return { ok: false, error: "Quantità non valida: usa per esempio 200." };
  return { ok: true, value: { amount, note: noteText(data.note) } };
}

/** La fragranza scelta conta solo se la formula ha la riga fragranza (es. non per il palo santo). */
export const productionLine = (line: PlanLine, recipe: readonly RecipeLine[]): PlanLine =>
  needsFragrance(line.productId, recipe) ? line : { ...line, fragranceId: null };

export function parseProductionInput(data: {
  productId: unknown;
  fragranceId: unknown;
  qty: unknown;
}): Parsed<PlanLine> {
  const productId = Number(data.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return { ok: false, error: "Scegli la formula." };
  }
  const f = str(data.fragranceId).trim();
  const fragranceId = f === "" ? null : Number(f);
  if (fragranceId !== null && (!Number.isInteger(fragranceId) || fragranceId <= 0)) {
    return { ok: false, error: "Fragranza non valida." };
  }
  const q = str(data.qty).trim();
  const qty = /^\d{1,5}$/.test(q) ? Number(q) : NaN;
  if (!(qty >= 1 && qty <= MAX_PIECES)) {
    return { ok: false, error: "Pezzi: un numero intero da 1 a 10000." };
  }
  return { ok: true, value: { productId, fragranceId, qty } };
}
