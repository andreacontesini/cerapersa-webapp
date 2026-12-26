import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { ShoppingPdfData } from "./shopping-pdf-data";

/**
 * Disegna la lista della spesa in un PDF A4 (Step 55). Gira nel browser (caricato solo quando
 * serve) e nei test; i font standard non si incorporano, il file resta leggero.
 */

const hex = (h: string) =>
  rgb(
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  );
// Colori della cassa (globals.css)
const INK = hex("#3b3738");
const MUTED = hex("#67636a");
const LINE = hex("#e6e1d8");
const SAGE = hex("#5f6657");
const SAGE_LIGHT = hex("#e4e6df");
const BRICK = hex("#a3402f");

const W = 595.28;
const H = 841.89;
const M = 48;
const BOTTOM = 64;

export async function renderShoppingPdf(data: ShoppingPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Lista della spesa ${data.dateLabel}`);
  doc.setAuthor("Cerapersa");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // I font standard non hanno tutti i caratteri: quelli mancanti diventano "?" invece di un errore
  const ok = new Map<string, boolean>();
  const safe = (f: PDFFont, s: string) =>
    [...s]
      .map((c) => {
        const k = `${f.name}${c}`;
        if (!ok.has(k)) {
          try {
            f.encodeText(c);
            ok.set(k, true);
          } catch {
            ok.set(k, false);
          }
        }
        return ok.get(k) ? c : c === "\u2009" || c === "\u00a0" ? " " : "?";
      })
      .join("");
  const width = (f: PDFFont, s: string, size: number) => f.widthOfTextAtSize(safe(f, s), size);

  /** A capo per parole; una parola troppo lunga (un link) si spezza dove serve. */
  const wrap = (f: PDFFont, s: string, size: number, max: number): string[] => {
    const lines: string[] = [];
    let line = "";
    const push = (word: string) => {
      const next = line ? `${line} ${word}` : word;
      if (width(f, next, size) <= max) {
        line = next;
        return;
      }
      if (line) lines.push(line);
      line = "";
      let rest = word;
      while (width(f, rest, size) > max) {
        let n = rest.length;
        while (n > 1 && width(f, rest.slice(0, n), size) > max) n--;
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    };
    for (const w of s.split(/\s+/).filter(Boolean)) push(w);
    if (line) lines.push(line);
    return lines;
  };

  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const text = (s: string, x: number, f: PDFFont, size: number, color = INK) =>
    page.drawText(safe(f, s), { x, y, size, font: f, color });
  const right = (s: string, xRight: number, f: PDFFont, size: number, color = INK) =>
    text(s, xRight - width(f, s, size), f, size, color);
  const rule = (color = LINE, thickness = 0.75) =>
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness, color });
  /** Pagina nuova se sotto non c'è posto per need punti. */
  const ensure = (need: number) => {
    if (y - need >= BOTTOM) return;
    page = doc.addPage([W, H]);
    y = H - M;
  };

  // Intestazione
  text("CERAPERSA", M, bold, 9, SAGE);
  right(data.dateLabel, W - M, font, 10, MUTED);
  y -= 30;
  text("Lista della spesa", M, bold, 24);
  y -= 16;
  rule(INK, 1);
  y -= 30;

  const section = (title: string) => {
    ensure(60);
    text(title.toUpperCase(), M, bold, 10, SAGE);
    y -= 10;
    rule();
    y -= 20;
  };

  // Da produrre
  section("Da produrre");
  if (data.produce.length === 0) {
    text("Nessuna produzione in programma.", M, font, 11, MUTED);
    y -= 24;
  }
  for (const k of data.produce) {
    ensure(48);
    text(k.title, M, bold, 13);
    right(`Totale ${k.totalLabel}`, W - M, bold, 11, SAGE);
    y -= 18;
    for (const r of k.rows) {
      ensure(20);
      text(r.name, M + 12, font, 11);
      right(r.pieces, W - M, font, 11);
      y -= 6;
      page.drawLine({
        start: { x: M + 12, y },
        end: { x: W - M, y },
        thickness: 0.5,
        color: LINE,
      });
      y -= 12;
    }
    y -= 12;
  }

  // Da comprare
  y -= 8;
  section("Da comprare");
  for (const e of data.errors) {
    for (const l of wrap(font, e, 10, W - 2 * M)) {
      ensure(16);
      text(l, M, font, 10, BRICK);
      y -= 14;
    }
    y -= 6;
  }
  if (data.buy.length === 0) {
    text("Hai tutto quello che serve per la produzione in programma.", M, font, 11, SAGE);
    y -= 24;
  }
  const BOX = 10;
  const TEXT_X = M + BOX + 12;
  const AMOUNT_W = 120;
  for (const g of data.buy) {
    ensure(56);
    text(g.title, M, bold, 13);
    y -= 20;
    for (const it of g.items) {
      const nameLines = wrap(bold, it.name, 11, W - M - TEXT_X - AMOUNT_W - 12);
      const info = [
        it.detail,
        it.supplier,
        it.originalName ? `nome originale ${it.originalName}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      const infoLines = wrap(font, info, 9, W - M - TEXT_X);
      const urlLines = it.url ? wrap(font, it.url, 8.5, W - M - TEXT_X) : [];
      ensure(nameLines.length * 14 + infoLines.length * 12 + urlLines.length * 11 + 18);
      // Casella da spuntare
      page.drawRectangle({
        x: M,
        y: y - 1.5,
        width: BOX,
        height: BOX,
        borderColor: INK,
        borderWidth: 0.9,
      });
      right(`compra ${it.amount}`, W - M, bold, 11, BRICK);
      for (const l of nameLines) {
        text(l, TEXT_X, bold, 11);
        y -= 14;
      }
      for (const l of infoLines) {
        text(l, TEXT_X, font, 9, MUTED);
        y -= 12;
      }
      for (const l of urlLines) {
        text(l, TEXT_X, font, 8.5, SAGE);
        y -= 11;
      }
      y -= 4;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: LINE });
      y -= 16;
    }
    y -= 8;
  }
  if (data.enoughCount > 0) {
    ensure(30);
    const n = data.enoughCount;
    const note =
      n === 1
        ? "1 materia della produzione basta già: non è in lista."
        : `${n} materie della produzione bastano già: non sono in lista.`;
    page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 24, color: SAGE_LIGHT });
    text(note, M + 10, font, 10, SAGE);
    y -= 32;
  }

  // Piè di pagina su ogni pagina
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const footer = `Cerapersa · Lista della spesa · ${data.dateLabel}`;
    p.drawText(safe(font, footer), { x: M, y: 32, size: 8.5, font, color: MUTED });
    const num = `Pagina ${i + 1} di ${pages.length}`;
    p.drawText(num, {
      x: W - M - font.widthOfTextAtSize(num, 8.5),
      y: 32,
      size: 8.5,
      font,
      color: MUTED,
    });
  });

  return doc.save();
}
