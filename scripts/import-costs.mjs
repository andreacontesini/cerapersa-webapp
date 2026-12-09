#!/usr/bin/env node
/**
 * Carica su D1 voci di costo e prodotti da costi-produzione.json (Step 31).
 * Il file ha dati economici veri: resta solo sul Mac (è in .gitignore).
 *
 *   npm run costs:import              database online
 *   npm run costs:import -- --local   database di sviluppo
 *   aggiungi un percorso se il file non è nella cartella del progetto
 *
 * Non sovrascrive nulla: voci e prodotti già presenti (stesso codice) restano come sono,
 * con le modifiche fatte dall'app. Dopo il primo caricamento i costi si cambiano dall'app.
 * Richiede wrangler collegato all'account Cloudflare (npx wrangler login).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const local = args.includes("--local");
const file = resolve(args.find((a) => !a.startsWith("--")) ?? "costi-produzione.json");
const where = local ? "database locale" : "database online";

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

let data;
try {
  data = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  fail(`Non riesco a leggere ${file}: ${e.message}`);
}

const PRODUCT_NAMES = { candela: "Candela", spray: "Spray ambiente", palo_santo: "Palo santo" };
/** Nomi brevi per la pagina; la descrizione completa va nella nota. */
const ITEM_NAMES = {
  cera_soia_sp50: "Cera di soia SP50",
  fragranza: "Fragranza",
  alcool_96: "Alcool 96°",
  acqua_demineralizzata: "Acqua demineralizzata",
  bicchiere_30cl: "Bicchiere 30 cl",
  stoppino_e_adesivo: "Stoppino e adesivo",
  tubo_cartone_candela: "Tubo in cartone",
  bottiglia_spray_250ml: "Bottiglia spray 250 ml",
  palo_santo_stick: "Palo santo (stick)",
};
const UNITS = new Set(["g", "ml", "pz", "stick"]);
// Categorie delle materie prime (Step 42): stessa tabella della migrazione 0025
const ITEM_CATEGORIES = {
  fragranza: "fragranza",
  bicchiere_30cl: "packaging",
  tubo_cartone_candela: "packaging",
  bottiglia_spray_250ml: "packaging",
  stoppino_e_adesivo: "accessori",
};
// Voce del JSON che nelle formule diventa la riga generica "fragranza scelta in produzione"
const GENERIC_FRAGRANCE = "fragranza";

const sql = (v) =>
  v === null || v === undefined
    ? "NULL"
    : typeof v === "number"
      ? String(v)
      : `'${String(v).replace(/'/g, "''")}'`;

/** Voce del JSON → riga di cost_items. */
function toItem(code, v, isComponent) {
  const name = ITEM_NAMES[code] ?? v.descrizione;
  const notes = [
    name === v.descrizione ? null : v.descrizione,
    v.nota,
    v.affidabilita ? `Affidabilità: ${v.affidabilita}` : null,
  ];
  if (Array.isArray(v.fornitori)) {
    notes.push(v.fornitori.map((f) => `${f.nome}: ${f.riferimento}`).join("; "));
  }
  let unit;
  let packQty;
  let packPrice;
  if (v.confezione) {
    unit = v.densita_g_ml ? "g" : v.confezione.unita;
    // alcool: confezione in ml, ricetta in grammi
    packQty = v.densita_g_ml
      ? Math.round(v.confezione.quantita * v.densita_g_ml)
      : v.confezione.quantita;
    packPrice = v.confezione.prezzo_cents;
    if (v.densita_g_ml) notes.push(`${v.confezione.quantita} ml ≈ ${packQty} g`);
  } else if (isComponent) {
    unit = "pz";
    packQty = 1;
    packPrice = Math.round(v.costo_per_pezzo_cents);
  } else {
    unit = v.unita;
    packQty = 100;
    packPrice = Math.round(v.costo_per_unita_cents * 100);
  }
  if (!UNITS.has(unit)) fail(`Voce ${code}: unità "${unit}" non gestita.`);
  return {
    code,
    name,
    category: ITEM_CATEGORIES[code] ?? "altro",
    unit,
    packQty,
    packPrice,
    supplier: v.fornitore ?? (v.fornitori ? `Media di ${v.fornitori.length} fornitori` : null),
    url: v.url ?? null,
    note: notes.filter(Boolean).join(" · ") || null,
  };
}

const items = [
  ...Object.entries(data.materie_prime ?? {}).map(([c, v]) => toItem(c, v, false)),
  ...Object.entries(data.componenti ?? {}).map(([c, v]) => toItem(c, v, true)),
];
const products = Object.entries(data.prodotti ?? {}).map(([code, p], i) => ({
  code,
  name: PRODUCT_NAMES[code] ?? code,
  description: p.descrizione ?? null,
  price: p.prezzo_vendita_cents,
  sort: i,
  lines: [
    ...(p.formula ?? []).map((f) => ({ item: f.voce, qty: f.quantita })),
    ...(p.componenti ?? []).map((c) => ({ item: c, qty: 1 })),
  ],
}));
for (const p of products) {
  for (const l of p.lines) {
    if (!items.some((i) => i.code === l.item))
      fail(`Prodotto ${p.code}: voce "${l.item}" mancante.`);
  }
}

const wrangler = (argsD1, stdout) =>
  execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "DB", local ? "--local" : "--remote", ...argsD1],
    {
      encoding: "utf8",
      stdio: ["ignore", stdout, "inherit"],
    },
  );

/** Una query con il risultato in JSON. */
const d1Query = (sqlText) => JSON.parse(wrangler(["--json", "--command", sqlText], "pipe"));

/**
 * Esegue un file SQL. Online wrangler stampa l'avanzamento del caricamento anche con --json,
 * quindi l'output non si legge: conta solo che il comando riesca (altrimenti lancia un errore).
 */
const d1File = (path) => wrangler(["--file", path, "--yes"], "inherit");

// Prodotti già presenti: la loro ricetta non si tocca
const existing = new Set(
  d1Query("SELECT code FROM cost_products WHERE code IS NOT NULL")[0].results.map((r) => r.code),
);

const now = new Date().toISOString();
const statements = [
  ...items.map(
    (i) =>
      `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, supplier, url, note, updated_at) ` +
      `VALUES (${[i.code, i.name, i.category, i.unit, i.packQty, i.packPrice, i.supplier, i.url, i.note, now].map(sql).join(", ")}) ` +
      `ON CONFLICT (code) DO NOTHING;`,
  ),
  ...products
    .filter((p) => !existing.has(p.code))
    .flatMap((p) => [
      `INSERT INTO cost_products (code, name, description, sale_price_cents, sort, updated_at) ` +
        `VALUES (${[p.code, p.name, p.description, p.price, p.sort, now].map(sql).join(", ")});`,
      ...p.lines.map((l) =>
        l.item === GENERIC_FRAGRANCE
          ? `INSERT INTO cost_recipe_lines (product_id, category, qty) ` +
            `SELECT p.id, 'fragranza', ${sql(l.qty)} FROM cost_products p ` +
            `WHERE p.code = ${sql(p.code)};`
          : `INSERT INTO cost_recipe_lines (product_id, item_id, qty) ` +
            `SELECT p.id, i.id, ${sql(l.qty)} FROM cost_products p, cost_items i ` +
            `WHERE p.code = ${sql(p.code)} AND i.code = ${sql(l.item)};`,
      ),
    ]),
];

const dir = mkdtempSync(join(tmpdir(), "costi-"));
try {
  const sqlFile = join(dir, "import.sql");
  writeFileSync(sqlFile, statements.join("\n"));
  d1File(sqlFile);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const added = products.filter((p) => !existing.has(p.code)).map((p) => p.name);
console.log(
  `\n✔ ${where}: ${items.length} voci controllate (le nuove aggiunte), ` +
    (added.length ? `prodotti aggiunti: ${added.join(", ")}.` : "nessun prodotto nuovo.") +
    (existing.size ? ` Già presenti e lasciati com'erano: ${[...existing].join(", ")}.` : "") +
    "\n",
);
