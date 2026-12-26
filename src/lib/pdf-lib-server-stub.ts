/**
 * Al posto di pdf-lib nel worker (alias in next.config.ts): il PDF della lista della spesa si crea
 * solo nel browser, così la libreria non pesa sul limite di 3 MiB di Cloudflare.
 */
const serverOnly = () => {
  throw new Error("pdf-lib è disponibile solo nel browser");
};
export const PDFDocument = { create: serverOnly };
export const rgb = serverOnly;
export const StandardFonts = {};
