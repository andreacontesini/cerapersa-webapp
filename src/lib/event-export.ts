import { eventBalance, giftsGiven, productsSold } from "./expenses-repo";
import { PAYMENT_LABELS } from "./direct-sales";
import type { EventRow } from "./events-repo";
import type { SaleWithLines } from "./sales-repo";
import { formatDate, formatDateTime, formatEventDate, formatTime } from "./time";
import { buildXlsx, type Cell, type Sheet } from "./xlsx";

/**
 * File Excel di un mercatino da salvare su Drive: Riepilogo, Prodotti venduti e Vendite.
 * Stessi conti della pagina Vendite (eventBalance e productsSold).
 */

const bold = (text: string): Cell => ({ text, bold: true });
const euro = (cents: number, isBold = false): Cell => ({ cents, bold: isBold });

const STATUS: Record<EventRow["status"], string> = {
  planned: "In programma",
  active: "In corso",
  closed: "Concluso",
};

export function eventExportSheets(
  event: Pick<EventRow, "name" | "date" | "location" | "status">,
  sales: SaleWithLines[],
  expenses: { amount_cents: number }[],
  now = new Date(),
): Sheet[] {
  const balance = eventBalance(
    sales.map((s) => s.sale),
    expenses,
  );
  const sold = productsSold(sales);
  const gifts = giftsGiven(sales);
  const pieces = sold.reduce((a, p) => a + p.qty, 0);
  const date = formatEventDate(event.date);

  const summary: Sheet = {
    name: "Riepilogo",
    widths: [24, 36],
    rows: [
      [bold("Evento"), event.name],
      ["Data", date.charAt(0).toUpperCase() + date.slice(1)],
      ["Luogo", event.location ?? ""],
      ["Stato", STATUS[event.status]],
      [],
      ["Vendite valide", balance.salesCount],
      ["Vendite annullate", balance.cancelledCount],
      ["Pezzi venduti", pieces],
      [],
      [bold("Incassato"), euro(balance.income, true)],
      ["Contanti", euro(balance.cash)],
      ["SumUp", euro(balance.sumup)],
      ...(balance.paypal > 0 ? [["PayPal", euro(balance.paypal)]] : []),
      ["Sconti concessi", euro(balance.discounts - gifts.valueCents)],
      ["Omaggi (pezzi)", gifts.pieces],
      ["Omaggi (valore)", euro(gifts.valueCents)],
      ["Scontrino medio", euro(balance.average)],
      ["Spese", euro(balance.spent)],
      [bold("Netto"), euro(balance.net, true)],
      [],
      ["Esportato il", formatDateTime(now)],
    ],
  };

  const products: Sheet = {
    name: "Prodotti venduti",
    widths: [40, 10, 14],
    freezeHeader: true,
    rows: [
      [bold("Prodotto"), bold("Pezzi"), bold("Incassato")],
      ...sold.map((p): Cell[] => [p.name, p.qty, euro(p.totalCents)]),
      [
        bold("Totale"),
        { number: pieces, bold: true },
        euro(
          sold.reduce((a, p) => a + p.totalCents, 0),
          true,
        ),
      ],
    ],
  };

  // Dalla prima all'ultima, come si leggono su un foglio
  const ordered = [...sales].sort((a, b) => a.sale.number - b.sale.number);
  const list: Sheet = {
    name: "Vendite",
    widths: [8, 12, 8, 12, 11, 50, 8, 12, 10, 12, 11, 24, 30],
    freezeHeader: true,
    rows: [
      [
        "N.",
        "Data",
        "Ora",
        "Operatore",
        "Pagamento",
        "Articoli",
        "Pezzi",
        "Subtotale",
        "Sconto",
        "Totale",
        "Stato",
        "Cliente",
        "Email",
      ].map(bold),
      ...ordered.map(({ sale, lines }): Cell[] => {
        const at = new Date(sale.created_at);
        const customer = [sale.customer_first_name, sale.customer_last_name]
          .filter(Boolean)
          .join(" ");
        return [
          sale.event_number,
          formatDate(at),
          formatTime(at),
          sale.created_by_name ?? "",
          PAYMENT_LABELS[sale.payment],
          lines
            .map(
              (l) =>
                `${l.qty}× ${l.name}${l.discount_type === "percent" && l.discount_value === 100 ? " (omaggio)" : ""}`,
            )
            .join("; "),
          lines.reduce((a, l) => a + l.qty, 0),
          euro(sale.subtotal_cents),
          euro(sale.discount_cents),
          euro(sale.total_cents),
          sale.status === "cancelled" ? "Annullata" : "Valida",
          customer,
          sale.customer_email ?? "",
        ];
      }),
    ],
  };

  return [summary, products, list];
}

export function eventExportXlsx(...args: Parameters<typeof eventExportSheets>): Uint8Array {
  return buildXlsx(eventExportSheets(...args));
}

/** "Cerapersa - Beauty Garden - 2026-12-06.xlsx" (senza caratteri vietati nei nomi di file). */
export function eventExportFilename(event: { name: string; date: string }): string {
  const name =
    event.name
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Evento";
  return `Cerapersa - ${name} - ${event.date}.xlsx`;
}
