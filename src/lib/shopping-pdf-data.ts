import {
  CATEGORY_LABELS,
  formatAmount,
  KIND_TITLES,
  piecesLabel,
  PRODUCTION_KINDS,
  type ProductionKind,
} from "./stock";
import { planTotals, shoppingList, toBuy, type StockData } from "./stock-production";

/**
 * Lista della spesa in PDF (Step 55): i testi già pronti, calcolati sul server e passati al
 * browser, che disegna il file. Niente prezzi: solo cosa produrre e cosa comprare.
 */
export interface ShoppingPdfData {
  /** Data leggibile, es. "26 dicembre 2026" */
  dateLabel: string;
  /** AAAA-MM-GG, per il nome del file */
  isoDate: string;
  produce: {
    kind: ProductionKind;
    title: string;
    /** Es. "35 candele" */
    totalLabel: string;
    rows: { name: string; pieces: string }[];
  }[];
  buy: {
    title: string;
    items: {
      name: string;
      /** Quanto comprare, es. "120 g" */
      amount: string;
      /** Es. "serve 340 g · hai 220 g" */
      detail: string;
      supplier: string | null;
      originalName: string | null;
      url: string | null;
    }[];
  }[];
  /** Materie che bastano già */
  enoughCount: number;
  errors: string[];
}

export function shoppingPdfData(d: StockData, dateLabel: string, isoDate: string): ShoppingPdfData {
  const { groups, errors } = shoppingList(d);
  const { groups: buy, enough } = toBuy(groups);
  const totals = planTotals(d.plan);
  const name = (id: number) => d.items.find((i) => i.id === id)?.name ?? "Fragranza eliminata";
  return {
    dateLabel,
    isoDate,
    produce: PRODUCTION_KINDS.flatMap((kind) => {
      const own = d.plan.filter((r) => r.kind === kind);
      if (own.length === 0) return [];
      return [
        {
          kind,
          title: KIND_TITLES[kind],
          totalLabel: piecesLabel(kind, totals[kind]),
          rows: own
            .map((r) => ({ name: name(r.fragrance_id), pieces: piecesLabel(kind, r.qty) }))
            .sort((a, b) => a.name.localeCompare(b.name, "it")),
        },
      ];
    }),
    buy: buy.map((g) => ({
      title: CATEGORY_LABELS[g.category],
      items: g.needs.map((n) => ({
        name: n.item.name,
        amount: formatAmount(n.missing, n.item.unit),
        detail: `serve ${formatAmount(n.need, n.item.unit)} · hai ${formatAmount(Math.max(0, n.stock), n.item.unit)}`,
        supplier: n.item.supplier,
        originalName: n.item.category === "fragranze" ? n.item.original_name : null,
        url: n.item.url,
      })),
    })),
    enoughCount: enough.length,
    errors,
  };
}
