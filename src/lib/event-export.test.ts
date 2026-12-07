import { describe, expect, it } from "vitest";
import { eventExportFilename, eventExportSheets, eventExportXlsx } from "./event-export";
import type { SaleWithLines } from "./sales-repo";
import { columnName, crc32 } from "./xlsx";

/** Legge uno zip "stored" (quello che scrive xlsx.ts) e controlla i CRC. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  const files = new Map<string, string>();
  let p = 0;
  while (view.getUint32(p, true) === 0x04034b50) {
    expect(view.getUint16(p + 8, true)).toBe(0); // non compresso
    const crc = view.getUint32(p + 14, true);
    const size = view.getUint32(p + 18, true);
    const nameLen = view.getUint16(p + 26, true);
    const name = dec.decode(bytes.subarray(p + 30, p + 30 + nameLen));
    const data = bytes.subarray(p + 30 + nameLen, p + 30 + nameLen + size);
    expect(crc32(data)).toBe(crc);
    files.set(name, dec.decode(data));
    p += 30 + nameLen + size;
  }
  expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
  expect(view.getUint16(bytes.length - 22 + 10, true)).toBe(files.size);
  return files;
}

const line = (name: string, qty: number, total: number, productId = name.length) => ({
  sale_id: "",
  product_id: productId,
  name,
  qty,
  unit_price_cents: total / qty,
  discount_type: null,
  discount_value: null,
  discount_cents: 0,
  total_cents: total,
  manage_stock: 1,
  counted: 1,
});

const sale = (
  number: number,
  over: Partial<SaleWithLines["sale"]>,
  lines: SaleWithLines["lines"],
): SaleWithLines => ({
  sale: {
    number,
    event_number: number,
    id: `s${number}`,
    event_id: "e1",
    event_name: "Beauty Garden",
    created_at: "2026-12-06T09:05:00.000Z",
    payment: "contanti",
    channel: "mercatino",
    subtotal_cents: 0,
    discount_cents: 0,
    total_cents: 0,
    cash_received_cents: null,
    customer_email: null,
    status: "completed",
    cancelled_at: null,
    stock_plan: "{}",
    stock_applied: 1,
    cancel_plan: null,
    customer_first_name: null,
    customer_last_name: null,
    brevo_status: null,
    brevo_error: null,
    brevo_synced_at: null,
    created_by: 1,
    cancelled_by: null,
    payment_changed_by: null,
    payment_changed_at: null,
    pay_later: 0,
    paid_at: null,
    paid_by: null,
    created_by_name: "Gilda",
    cancelled_by_name: null,
    payment_changed_by_name: null,
    ...over,
  },
  lines,
});

const event = {
  name: "Beauty Garden",
  date: "2026-12-06",
  location: "Milano",
  status: "closed" as const,
};
const sales = [
  sale(2, { payment: "sumup", subtotal_cents: 2400, discount_cents: 400, total_cents: 2000 }, [
    line("Lavanda", 2, 2000, 1),
  ]),
  sale(
    1,
    {
      subtotal_cents: 1500,
      total_cents: 1500,
      customer_first_name: "Anna",
      customer_last_name: "Rossi",
      customer_email: "anna@example.com",
    },
    [line("Lavanda", 1, 1000, 1), line("Fico & <Miele>", 1, 500, 2)],
  ),
  sale(3, { status: "cancelled", total_cents: 900, subtotal_cents: 900 }, [
    line("Fico", 1, 900, 2),
  ]),
];

describe("esportazione Excel del mercatino", () => {
  it("riepilogo con gli stessi conti della pagina Vendite", () => {
    const [summary, products, list] = eventExportSheets(event, sales, [{ amount_cents: 1000 }]);
    const value = (label: string) => summary.rows.find((r) => r[0] === label)?.[1];
    expect(value("Vendite valide")).toBe(2);
    expect(value("Vendite annullate")).toBe(1);
    expect(value("Pezzi venduti")).toBe(4);
    expect(value("Contanti")).toEqual({ cents: 1500, bold: false });
    expect(value("SumUp")).toEqual({ cents: 2000, bold: false });
    expect(value("Sconti concessi")).toEqual({ cents: 400, bold: false });
    expect(value("Spese")).toEqual({ cents: 1000, bold: false });
    expect(summary.rows.find((r) => JSON.stringify(r[0] ?? null).includes("Netto"))?.[1]).toEqual({
      cents: 2500,
      bold: true,
    });

    // Prodotti: annullate escluse, dal più venduto, con totale
    expect(products.rows.slice(1, -1)).toEqual([
      ["Lavanda", 3, { cents: 3000, bold: false }],
      ["Fico & <Miele>", 1, { cents: 500, bold: false }],
    ]);

    // Vendite: dalla prima, annullate comprese e segnate
    expect(list.rows.slice(1).map((r) => [r[0], r[10]])).toEqual([
      [1, "Valida"],
      [2, "Valida"],
      [3, "Annullata"],
    ]);
    expect(list.rows[1].slice(1, 6)).toEqual([
      "06/12/2026",
      "10:05", // ora italiana
      "Gilda",
      "Contanti",
      "1× Lavanda; 1× Fico & <Miele>",
    ]);
    expect(list.rows[1].slice(11)).toEqual(["Anna Rossi", "anna@example.com"]);
  });

  it("produce un .xlsx valido con tre fogli e testo con caratteri speciali", () => {
    const files = unzip(eventExportXlsx(event, sales, []));
    expect([...files.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
      "xl/worksheets/sheet3.xml",
    ]);
    expect(files.get("xl/workbook.xml")).toContain('<sheet name="Prodotti venduti"');
    const products = files.get("xl/worksheets/sheet2.xml")!;
    expect(products).toContain("Fico &amp; &lt;Miele&gt;");
    expect(products).toContain('<c r="C2" s="2"><v>30</v></c>'); // 30 € in formato euro
  });

  it("nome del file senza caratteri vietati", () => {
    expect(eventExportFilename({ name: "Natale 2026: Milano/Brera", date: "2026-12-06" })).toBe(
      "Cerapersa - Natale 2026 Milano Brera - 2026-12-06.xlsx",
    );
  });

  it("nomi delle colonne", () => {
    expect([0, 25, 26, 27, 701].map(columnName)).toEqual(["A", "Z", "AA", "AB", "ZZ"]);
  });
});
