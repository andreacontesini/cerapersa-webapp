import { z } from "zod";
import {
  cartTotals,
  isValidEmail,
  lineDiscountCents,
  lineSubtotal,
  LINE_CATEGORIES,
  normalizeEmail,
  type CartLine,
  type LineCategory,
} from "./cart";
import type { PosProduct } from "./catalog";
import { CHANNEL_PAYMENTS, CUSTOM_NAME_MAX } from "./direct-sales";

const discountSchema = z.union([
  z.object({ type: z.literal("amount"), cents: z.number().int() }),
  z.object({ type: z.literal("percent"), percent: z.number() }),
]);

/** Dati inviati dalla cassa per registrare una vendita. */
export const saleInputSchema = z
  .object({
    /** Id univoco della vendita, generato nel browser: protegge da doppioni */
    saleId: z.uuid(),
    /** mercatino: vendita all'evento attivo; diretta: vendita a mercatino spento */
    channel: z.enum(["mercatino", "diretta"]).optional().default("mercatino"),
    eventId: z.string().min(1),
    payment: z.enum(["contanti", "sumup", "paypal"]),
    /** Solo vendite dirette: giorno della vendita (AAAA-MM-GG), vuoto = oggi */
    soldOn: z.string().max(10).optional(),
    /** Solo vendite dirette: il cliente pagherà più avanti (resta "in attesa di pagamento") */
    payLater: z.boolean().optional().default(false),
    /** Solo vendite dirette: ritiro di una prenotazione (i pezzi sono già fuori dalla giacenza) */
    reservationId: z.uuid().optional(),
    customerEmail: z.string().max(254).optional().default(""),
    customerFirstName: z.string().max(60).optional().default(""),
    customerLastName: z.string().max(60).optional().default(""),
    cashReceivedCents: z.number().int().nonnegative().nullable().optional().default(null),
    /** Totale mostrato in cassa: se il server calcola un totale diverso, la vendita si ferma */
    expectedTotalCents: z.number().int().nonnegative(),
    lines: z
      .array(
        z.object({
          // Negativo = prodotto creato solo per l'evento (vendita diretta: prodotto personalizzato)
          productId: z
            .number()
            .int()
            .refine((id) => id !== 0),
          name: z.string().max(CUSTOM_NAME_MAX),
          unitPriceCents: z.number().int().nonnegative(),
          qty: z.number().int().positive().max(999),
          discount: discountSchema.nullable(),
          // Solo prodotti personalizzati; assente dalle casse aperte con la versione di prima
          category: z.enum(LINE_CATEGORIES).optional(),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine((v) => CHANNEL_PAYMENTS[v.channel].includes(v.payment), {
    message: "Metodo di pagamento non valido per questa vendita.",
    path: ["payment"],
  })
  .refine((v) => !v.payLater || v.channel === "diretta", {
    message: "Il pagamento in futuro c'è solo nelle vendite dirette.",
    path: ["payLater"],
  })
  .refine((v) => !v.reservationId || v.channel === "diretta", {
    message: "Le prenotazioni si ritirano solo nelle vendite dirette.",
    path: ["reservationId"],
  });

export type SaleInput = z.infer<typeof saleInputSchema>;

export interface PlannedLine {
  productId: number;
  name: string;
  qty: number;
  unitPriceCents: number;
  discountType: "amount" | "percent" | null;
  discountValue: number | null;
  discountCents: number;
  totalCents: number;
  /** Giacenza WooCommerce gestita: va scalata */
  manageStock: boolean;
  /** Pezzi al banco contati: vanno scalati */
  counted: boolean;
  /** Prodotto personalizzato: categoria scelta in cassa (null per gli altri) */
  category?: LineCategory | null;
}

/** Valori finali dopo la vendita, per prodotto: giacenza WooCommerce e pezzi al banco. */
export type StockPlan = Record<string, { stock?: number; event?: number }>;

export interface SalePlan {
  errors: string[];
  lines: PlannedLine[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  stockPlan: StockPlan;
}

/**
 * Controlla la vendita con i dati appena letti da WooCommerce e calcola i valori finali
 * di giacenze e pezzi al banco. Se un prezzo è cambiato rispetto al carrello, la vendita si
 * ferma: il cliente deve pagare l'importo che gli è stato detto.
 */
export function planSale(input: SaleInput, products: PosProduct[]): SalePlan {
  const byId = new Map(products.map((p) => [p.id, p]));
  const errors: string[] = [];
  const merged = new Map<number, CartLine>();
  for (const l of input.lines) {
    if (merged.has(l.productId)) errors.push(`${l.name} compare due volte nel carrello.`);
    else merged.set(l.productId, l);
  }

  const lines: PlannedLine[] = [];
  const stockPlan: StockPlan = {};
  for (const l of merged.values()) {
    const p = byId.get(l.productId);
    if (!p) {
      errors.push(`${l.name} non è più disponibile in cassa.`);
      continue;
    }
    if (p.priceCents !== l.unitPriceCents) {
      errors.push(`Il prezzo di ${p.name} è cambiato: ricontrolla il carrello.`);
    }
    if (p.eventStock !== null && l.qty > p.eventStock) {
      errors.push(
        p.eventStock === 0
          ? `${p.name} è finito al banco.`
          : `${p.name}: al banco ne restano ${p.eventStock}, nel carrello ne hai ${l.qty}.`,
      );
    }
    if (p.manageStock && l.qty > Math.max(0, p.stockTotal ?? 0)) {
      errors.push(`${p.name}: su WooCommerce la giacenza totale è ${p.stockTotal ?? 0}.`);
    }
    const discountCents = lineDiscountCents(l);
    lines.push({
      productId: p.id,
      name: p.name,
      qty: l.qty,
      unitPriceCents: l.unitPriceCents,
      discountType: l.discount?.type ?? null,
      discountValue: l.discount
        ? l.discount.type === "amount"
          ? l.discount.cents
          : l.discount.percent
        : null,
      discountCents,
      totalCents: lineSubtotal(l) - discountCents,
      manageStock: p.manageStock,
      counted: p.eventStock !== null,
      category: l.productId < 0 ? (l.category ?? null) : null,
    });
    const target: { stock?: number; event?: number } = {};
    if (p.manageStock) target.stock = (p.stockTotal ?? 0) - l.qty;
    if (p.eventStock !== null) target.event = Math.max(0, p.eventStock - l.qty);
    if (target.stock !== undefined || target.event !== undefined) stockPlan[String(p.id)] = target;
  }

  const totals = cartTotals([...merged.values()]);
  if (errors.length === 0 && totals.total !== input.expectedTotalCents) {
    errors.push("Il totale è cambiato: ricontrolla il carrello prima di confermare.");
  }
  const rawEmail = input.customerEmail.trim();
  if (rawEmail && !isValidEmail(rawEmail)) errors.push("L'email del cliente non è valida.");

  return {
    errors,
    lines,
    subtotalCents: totals.subtotal,
    discountCents: totals.discount,
    totalCents: totals.total,
    email: rawEmail ? normalizeEmail(rawEmail) : null,
    firstName: input.customerFirstName.trim() || null,
    lastName: input.customerLastName.trim() || null,
    stockPlan,
  };
}

/** Aggiornamenti per WooCommerce: solo la giacenza totale dei prodotti gestiti (valori assoluti). */
export function stockPlanToWooUpdates(plan: StockPlan) {
  return Object.entries(plan)
    .filter(([, t]) => t.stock !== undefined)
    .map(([id, t]) => ({ id: Number(id), stock_quantity: t.stock! }));
}

/** Aggiornamenti dei pezzi al banco (D1) a partire dal piano. */
export function stockPlanToEventUpdates(plan: StockPlan) {
  return Object.entries(plan)
    .filter(([, t]) => t.event !== undefined)
    .map(([id, t]) => ({ id: Number(id), qty: t.event! }));
}
