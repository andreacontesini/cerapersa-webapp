# Produzione rifatta, archivio Fragranze e Margini a mano (Step 43) – piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Margini calcola dai costi per voce scritti a mano e dalle formule; nuova pagina Fragranze (archivio con giacenza e uso); Produzione rifatta con calcolatore, piano salvato, riepilogo e consigli.

**Architecture:** Migrazione D1 0026 (tabelle `fragrances` e `production_plan`, `cost_products.kind`, fragranze spostate fuori da `cost_items`, voce unica "Fragranza", righe generiche convertite). Logica pura in `src/lib/fragrances.ts` e `src/lib/production-plan.ts`, repository in `src/lib/fragrances-repo.ts` e `src/lib/production-plan-repo.ts`; `costs.ts` perde le righe generiche. Pagine server component con componenti client e azioni server, come il resto dell'app. Si eliminano `materials.ts`, `materials-repo.ts` e i componenti di Produzione non più usati.

**Tech Stack:** Next.js (App Router, versione del progetto: leggere `node_modules/next/dist/docs/` prima di toccare API di Next), React, Tailwind, zod, Cloudflare D1 via OpenNext, Vitest con `node:sqlite` (`src/lib/db/sqlite-test.ts`).

**Spec:** [docs/superpowers/specs/2026-12-11-produzione-fragranze-margini-design.md](../specs/2026-12-11-produzione-fragranze-margini-design.md)

## Global Constraints

- Lavoro solo sul ramo `step-43-produzione-fragranze`. **Niente push su `main`, deploy, `npm run db:migrate:remote` o comandi `--remote`** finché Andrea non ha provato e detto ok.
- Migrazioni in locale: appena scritta la 0026, `npm run db:migrate:local` **prima** di toccare il codice che la usa (il server di Andrea su :3000 ricarica subito).
- Mai cancellare utenti locali; per gli screenshot utente temporaneo `verifica`, poi `DELETE FROM users WHERE username='verifica'`. Non avviare un secondo `next dev`: per le verifiche `npx opennextjs-cloudflare preview --port 8799` dopo `npm run cf:size`.
- Interfaccia in italiano; importi in centesimi interi; `Page`, `PageHeader`, `Section` e scala di testo del progetto (niente `text-[Npx]`); input da 16 px su telefono; pulsanti outline su riquadri colorati; nessuno spostamento di layout ai clic.
- Ogni scrittura registra l'operatore (`currentUser()`); errori imprevisti → `systemLog()`; nessuna scrittura su WooCommerce, niente `withStockLock`.
- Niente dati economici veri nei test (valori di esempio).
- Nessuna nuova dipendenza. Prima di ogni commit: `npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check` (tutto il repository), `npm run build`; a fine step `npm run cf:size` con il valore nel messaggio di commit. Gate sul codice d'uscita vero: `npm test >/dev/null && git commit …`, mai `npm test | grep` in una catena.
- Arrotondamenti: quantità dalle formule **per eccesso** all'unità intera sul totale della voce; pezzi **per difetto**.

## Review Focus

1. **Note delle fragranze modificate a mano** prima della migrazione online: senza "Nome originale: " o "Usata per:" la migrazione non deve fallire (nome originale vuoto, uso `entrambi`). Test in Task 1.
2. **Nomi di fragranza doppi** in `cost_items` (es. aggiunte a mano con lo stesso nome): `fragrances.name` è UNIQUE e la migrazione online fallirebbe. Prima della migrazione online si controlla (Task 10); il repository rifiuta i doppioni senza distinguere maiuscole (test in Task 2).
3. **"Aggiungi al piano" due volte sullo stesso prodotto senza fragranza** (palo santo): l'UNIQUE di SQLite non vale con NULL, la somma la deve fare il repository. Test in Task 4.
4. **Fragranza eliminata mentre è nel piano**: la riga resta, il riepilogo la mette negli errori senza rompere il resto. Test in Task 3 e Task 4.
5. **Giacenza scritta come "0" o con la virgola** ("12,5"): deve salvarsi (0 è valido nella giacenza, a differenza delle quantità delle formule). Test in Task 2.

---

## File structure

| File                                                   | Ruolo                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `migrations/0026_fragrances_plan.sql` (nuovo)          | Archivio, piano, `kind`, voce Fragranza, righe generiche convertite                                                |
| `src/lib/db/migration-0026.test.ts` (nuovo)            | Test della migrazione                                                                                              |
| `src/lib/product-kinds.ts` (nuovo)                     | Tipi di prodotto (candela, spray, altro)                                                                           |
| `src/lib/fragrances.ts` (nuovo)                        | Tipi, usi, validazione dell'archivio, compatibilità uso/tipo                                                       |
| `src/lib/fragrances-repo.ts` (nuovo)                   | CRUD archivio e giacenza                                                                                           |
| `src/lib/production-plan.ts` (nuovo)                   | Calcolatore, riepilogo del piano, consigli (funzioni pure)                                                         |
| `src/lib/production-plan-repo.ts` (nuovo)              | Piano salvato su D1                                                                                                |
| `src/lib/costs.ts`, `src/lib/costs-repo.ts` (modifica) | Niente righe generiche, `kind`, voci senza categoria/fornitore nell'interfaccia, Fragranza non eliminabile         |
| `src/lib/material-categories.ts` (modifica)            | Tolti `GENERIC_CATEGORIES` e `CATEGORY_DEFAULT_UNIT`                                                               |
| `src/app/(cassa)/margini/*` (modifica)                 | Voci di costo modificabili                                                                                         |
| `src/app/(cassa)/fragranze/*` (nuovo)                  | Pagina archivio                                                                                                    |
| `src/app/(cassa)/produzione/*` (rifatta)               | Calcolatore, piano, consigli, formule, pagina stampabile                                                           |
| `src/components/layout/main-nav.tsx` (modifica)        | Voce Fragranze                                                                                                     |
| `scripts/import-costs.mjs` (modifica)                  | Riga fragranza su voce, non più generica                                                                           |
| Eliminati                                              | `src/lib/materials.ts`, `src/lib/materials-repo.ts`, `src/lib/materials*.test.ts`, componenti vecchi di Produzione |

---

### Task 0: Ramo

- [ ] **Step 1: Crea il ramo**

```bash
git switch main && git pull --ff-only && git switch -c step-43-produzione-fragranze
```

---

### Task 1: Migrazione 0026

**Files:**

- Create: `migrations/0026_fragrances_plan.sql`
- Test: `src/lib/db/migration-0026.test.ts`

**Interfaces:**

- Produces: tabelle `fragrances`, `production_plan`; colonna `cost_products.kind`; voce `cost_items.code = 'fragranza'`; nessuna riga `cost_recipe_lines.category` non nulla.

- [ ] **Step 1: Scrivi il test**

```ts
import { describe, expect, it } from "vitest";
import { createTestDb } from "./sqlite-test";

// Migrazione 0026: archivio fragranze, piano di produzione, tipo del prodotto.
describe("migrazione 0026 (fragranze e piano)", () => {
  function before() {
    const db = createTestDb({ before: "0026" });
    const item = db.raw.prepare(
      `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, supplier, url,
         note, stock_qty, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01')`,
    );
    item.run("cera_soia_sp50", "Cera", "altro", "g", 5000, 4000, "Fornitore A", null, null, 0);
    item.run(
      "app-1",
      "Lavanda",
      "fragranza",
      "g",
      50,
      634,
      "Fornitore B",
      "https://esempio.it/lavanda",
      "Nome originale: Lavender Dream · Usata per: candele · Famiglia: Floreale",
      15,
    );
    item.run(
      "app-2",
      "Mare",
      "fragranza",
      "g",
      100,
      0,
      "Fornitore C",
      null,
      "Nome originale: Sea Salt · Usata per: spray · Prezzo da inserire",
      0,
    );
    item.run(
      "app-3",
      "Bosco",
      "fragranza",
      "g",
      100,
      0,
      null,
      null,
      "Nome originale: Forest · Usata per: candele e spray",
      40.5,
    );
    item.run("app-4", "Scritta a mano", "fragranza", "g", 100, 0, null, null, "Nota mia", 0);
    item.run(null, "Senza codice", "fragranza", "g", 100, 0, null, null, null, 0);
    db.raw.exec(
      `INSERT INTO cost_products (code, name, sale_price_cents, updated_at) VALUES
         ('candela', 'Candela', 2000, 'x'), ('spray', 'Spray', 1800, 'x'), ('palo_santo', 'Palo', 500, 'x');
       INSERT INTO cost_recipe_lines (product_id, item_id, category, qty) VALUES
         (1, 1, NULL, 180), (1, NULL, 'fragranza', 16.4), (2, NULL, 'fragranza', 23);
       INSERT INTO productions (product_id, fragrance_item_id, qty, created_at) VALUES (1, 2, 3, 'x');
       INSERT INTO material_movements (item_id, delta, reason, created_at) VALUES (2, 15, 'correzione', 'x');`,
    );
    return db;
  }

  it("sposta le fragranze nell'archivio con nome originale, uso, giacenza e prezzo nella nota", () => {
    const db = before();
    db.migrateRest();
    expect(
      db.raw
        .prepare(
          "SELECT name, original_name, supplier, url, uses, stock_g, note FROM fragrances ORDER BY name",
        )
        .all(),
    ).toEqual([
      {
        name: "Bosco",
        original_name: "Forest",
        supplier: null,
        url: null,
        uses: "entrambi",
        stock_g: 40.5,
        note: "Nome originale: Forest · Usata per: candele e spray",
      },
      {
        name: "Lavanda",
        original_name: "Lavender Dream",
        supplier: "Fornitore B",
        url: "https://esempio.it/lavanda",
        uses: "candele",
        stock_g: 15,
        note: "Nome originale: Lavender Dream · Usata per: candele · Famiglia: Floreale · Prezzo: 6,34 € per 50 g",
      },
      {
        name: "Mare",
        original_name: "Sea Salt",
        supplier: "Fornitore C",
        url: null,
        uses: "spray",
        stock_g: 0,
        note: "Nome originale: Sea Salt · Usata per: spray · Prezzo da inserire",
      },
      {
        name: "Scritta a mano",
        original_name: null,
        supplier: null,
        url: null,
        uses: "entrambi",
        stock_g: 0,
        note: "Nota mia",
      },
      {
        name: "Senza codice",
        original_name: null,
        supplier: null,
        url: null,
        uses: "entrambi",
        stock_g: 0,
        note: null,
      },
    ]);
  });

  it("lascia solo le voci di costo, ricrea la Fragranza e converte le righe generiche", () => {
    const db = before();
    db.migrateRest();
    const items = db.raw
      .prepare(
        "SELECT id, code, name, category, pack_qty, pack_price_cents FROM cost_items ORDER BY id",
      )
      .all() as { id: number; code: string; name: string }[];
    expect(items.map((i) => i.name)).toEqual(["Cera", "Fragranza"]);
    const fragranza = items[1] as unknown as Record<string, unknown>;
    expect(fragranza).toMatchObject({
      code: "fragranza",
      category: "fragranza",
      pack_qty: 100,
      pack_price_cents: 1268,
    });
    expect(
      db.raw
        .prepare("SELECT product_id, item_id, category, qty FROM cost_recipe_lines ORDER BY id")
        .all(),
    ).toEqual([
      { product_id: 1, item_id: items[0].id, category: null, qty: 180 },
      { product_id: 1, item_id: items[1].id, category: null, qty: 16.4 },
      { product_id: 2, item_id: items[1].id, category: null, qty: 23 },
    ]);
    expect(db.raw.prepare("SELECT fragrance_item_id FROM productions").all()).toEqual([
      { fragrance_item_id: null },
    ]);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM material_movements").get()).toEqual({ n: 0 });
    expect(db.raw.prepare("SELECT code, kind FROM cost_products ORDER BY id").all()).toEqual([
      { code: "candela", kind: "candela" },
      { code: "spray", kind: "spray" },
      { code: "palo_santo", kind: "altro" },
    ]);
  });

  it("non duplica la voce Fragranza se esiste già", () => {
    const db = createTestDb({ before: "0026" });
    db.raw.exec(
      `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, updated_at)
       VALUES ('fragranza', 'Fragranza media', 'fragranza', 'g', 100, 1300, 'x')`,
    );
    db.migrateRest();
    expect(db.raw.prepare("SELECT name, pack_price_cents FROM cost_items").all()).toEqual([
      { name: "Fragranza media", pack_price_cents: 1300 },
    ]);
  });

  it("vincoli: uso, tipo e pezzi del piano", () => {
    const db = createTestDb();
    expect(() =>
      db.raw.exec(`INSERT INTO fragrances (name, uses, updated_at) VALUES ('X', 'boh', 'x')`),
    ).toThrow();
    db.raw.exec(`INSERT INTO fragrances (name, updated_at) VALUES ('X', 'x')`);
    expect(() =>
      db.raw.exec(`INSERT INTO fragrances (name, updated_at) VALUES ('X', 'x')`),
    ).toThrow(); // nome doppio
    expect(() =>
      db.raw.exec(
        `INSERT INTO cost_products (name, sale_price_cents, updated_at, kind) VALUES ('P', 1, 'x', 'boh')`,
      ),
    ).toThrow();
    db.raw.exec(
      `INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('P', 1, 'x')`,
    );
    expect(() =>
      db.raw.exec(
        `INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, updated_at)
         VALUES (1, 1, 0, 'x', 'x')`,
      ),
    ).toThrow();
  });

  it("piano: prodotto eliminato → riga eliminata; fragranza eliminata → fragranza vuota", () => {
    const db = createTestDb();
    db.raw.exec(
      `INSERT INTO fragrances (name, updated_at) VALUES ('X', 'x');
       INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('P', 1, 'x'), ('Q', 1, 'x');
       INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, updated_at)
         VALUES (1, 1, 2, 'x', 'x'), (2, 1, 3, 'x', 'x');
       DELETE FROM fragrances WHERE id = 1;
       DELETE FROM cost_products WHERE id = 2;`,
    );
    expect(
      db.raw.prepare("SELECT product_id, fragrance_id, qty FROM production_plan").all(),
    ).toEqual([{ product_id: 1, fragrance_id: null, qty: 2 }]);
  });
});
```

- [ ] **Step 2: Lancia il test e guardalo fallire**

Run: `npx vitest run src/lib/db/migration-0026.test.ts`
Expected: FAIL con "Migrazione 0026 non trovata".

- [ ] **Step 3: Scrivi la migrazione**

```sql
-- Step 43: archivio fragranze, piano di produzione condiviso, tipo del prodotto.
-- Le fragranze escono da cost_items (che resta l'elenco delle voci di costo di Margini);
-- la fragranza nei costi torna una voce unica a 12,68 cent/g.

CREATE TABLE fragrances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- come la chiama Andrea (nome in cassa)
  name TEXT NOT NULL UNIQUE,
  original_name TEXT,
  supplier TEXT,
  url TEXT,
  uses TEXT NOT NULL DEFAULT 'entrambi' CHECK (uses IN ('candele', 'spray', 'entrambi')),
  stock_g REAL NOT NULL DEFAULT 0,
  note TEXT,
  updated_at TEXT NOT NULL,
  updated_by INTEGER
);

-- Note scritte dallo script del 2026-12-09: "Nome originale: X · Usata per: Y · …".
-- Se la nota ha un'altra forma, nome originale vuoto e uso "entrambi".
INSERT INTO fragrances (name, original_name, supplier, url, uses, stock_g, note, updated_at, updated_by)
SELECT
  name,
  CASE WHEN note LIKE 'Nome originale: %' THEN
    CASE WHEN instr(substr(note, 17), ' · ') > 0
      THEN substr(note, 17, instr(substr(note, 17), ' · ') - 1)
      ELSE substr(note, 17) END
  END,
  supplier,
  url,
  CASE
    WHEN note LIKE '%Usata per: candele e spray%' THEN 'entrambi'
    WHEN note LIKE '%Usata per: candele%' THEN 'candele'
    WHEN note LIKE '%Usata per: spray%' THEN 'spray'
    ELSE 'entrambi'
  END,
  stock_qty,
  CASE WHEN pack_price_cents > 0 THEN
    COALESCE(note || ' · ', '') || 'Prezzo: ' ||
    printf('%d,%02d', pack_price_cents / 100, pack_price_cents % 100) || ' € per ' ||
    printf('%g', pack_qty) || ' ' || unit
  ELSE note END,
  updated_at,
  updated_by
FROM cost_items
WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza');

-- Riferimenti alle fragranze spostate: le tabelle di produzioni e movimenti non si usano più.
UPDATE productions SET fragrance_item_id = NULL WHERE fragrance_item_id IN (
  SELECT id FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza'));
DELETE FROM material_movements WHERE item_id IN (
  SELECT id FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza'));
DELETE FROM cost_recipe_lines WHERE item_id IN (
  SELECT id FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza'));
DELETE FROM cost_items WHERE category = 'fragranza' AND (code IS NULL OR code <> 'fragranza');

-- Voce unica "Fragranza" per i costi (eliminata il 2026-12-10, valore di allora)
INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, note, updated_at)
SELECT 'fragranza', 'Fragranza', 'fragranza', 'g', 100, 1268,
  'Costo medio di una fragranza, uguale per tutte', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE NOT EXISTS (SELECT 1 FROM cost_items WHERE code = 'fragranza');

-- Le righe generiche "fragranza" diventano righe sulla voce Fragranza
UPDATE cost_recipe_lines
SET item_id = (SELECT id FROM cost_items WHERE code = 'fragranza'), category = NULL
WHERE category = 'fragranza';

-- Tipo del prodotto, per proporre solo le fragranze adatte
ALTER TABLE cost_products ADD COLUMN kind TEXT NOT NULL DEFAULT 'altro'
  CHECK (kind IN ('candela', 'spray', 'altro'));
UPDATE cost_products SET kind = CASE code WHEN 'candela' THEN 'candela' WHEN 'spray' THEN 'spray' ELSE 'altro' END;

-- Piano di produzione condiviso (uno solo)
CREATE TABLE production_plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES cost_products (id) ON DELETE CASCADE,
  fragrance_id INTEGER REFERENCES fragrances (id) ON DELETE SET NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  created_at TEXT NOT NULL,
  created_by INTEGER,
  updated_at TEXT NOT NULL,
  updated_by INTEGER,
  UNIQUE (product_id, fragrance_id)
);
```

- [ ] **Step 4: Lancia il test**

Run: `npx vitest run src/lib/db/migration-0026.test.ts`
Expected: PASS. Se `printf('%g', 50.0)` desse `50.0` invece di `50`, sostituire con `CASE WHEN pack_qty = CAST(pack_qty AS INTEGER) THEN CAST(pack_qty AS INTEGER) ELSE pack_qty END`.

- [ ] **Step 5: Applica in locale subito**

Run: `npm run db:migrate:local`
Expected: `0026_fragrances_plan.sql ✅`. Poi controlla: `sqlite3 .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite "select count(*) from fragrances; select name, pack_price_cents from cost_items where code='fragranza'"` → `45` e `Fragranza|1268`.

Da qui la pagina Produzione attuale si rompe in locale (non trova più le fragranze): è atteso, le Task successive la rifanno. Avvisa Andrea se sta usando il server su :3000.

- [ ] **Step 6: Commit**

```bash
npm test >/dev/null && git add migrations/0026_fragrances_plan.sql src/lib/db/migration-0026.test.ts && git commit -m "Step 43: migrazione 0026 (archivio fragranze, piano, tipo prodotto)"
```

---

### Task 2: Archivio fragranze – logica e repository

**Files:**

- Create: `src/lib/product-kinds.ts`, `src/lib/fragrances.ts`, `src/lib/fragrances-repo.ts`
- Test: `src/lib/fragrances.test.ts`, `src/lib/fragrances-repo.test.ts`

**Interfaces:**

- Produces:
  - `PRODUCT_KINDS = ["candela","spray","altro"] as const`, `type ProductKind`, `KIND_LABELS: Record<ProductKind,string>`, `isProductKind(v): v is ProductKind`
  - `FRAGRANCE_USES = ["candele","spray","entrambi"] as const`, `type FragranceUse`, `USE_LABELS`
  - `interface Fragrance { id: number; name: string; original_name: string | null; supplier: string | null; url: string | null; uses: FragranceUse; stock_g: number; note: string | null; updated_at: string; updated_by: number | null }`
  - `interface FragranceInput { name: string; originalName: string | null; supplier: string | null; url: string | null; uses: FragranceUse; note: string | null }`
  - `parseFragranceInput(data: Record<string, unknown>): Parsed<FragranceInput>`
  - `parseGrams(text: string): number | null` (accetta 0, virgola, max 3 decimali)
  - `fitsKind(uses: FragranceUse, kind: ProductKind): boolean`
  - `listFragrances(db): Promise<Fragrance[]>` (per nome, senza maiuscole)
  - `saveFragrance(db, id: number | null, v: FragranceInput, by): Promise<"ok" | "duplicate" | "missing">`
  - `setFragranceStock(db, id, grams, by): Promise<boolean>`
  - `deleteFragrance(db, id): Promise<boolean>`

- [ ] **Step 1: Scrivi i test della logica** (`src/lib/fragrances.test.ts`)

```ts
import { describe, expect, it } from "vitest";
import { fitsKind, parseFragranceInput, parseGrams } from "./fragrances";

describe("archivio fragranze", () => {
  it("valida il modulo", () => {
    expect(
      parseFragranceInput({
        name: " Lavanda ",
        originalName: "Lavender",
        supplier: "",
        url: "https://esempio.it/x",
        uses: "candele",
        note: "",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Lavanda",
        originalName: "Lavender",
        supplier: null,
        url: "https://esempio.it/x",
        uses: "candele",
        note: null,
      },
    });
    expect(parseFragranceInput({ name: "", uses: "candele" }).ok).toBe(false);
    expect(parseFragranceInput({ name: "X", uses: "boh" }).ok).toBe(false);
    expect(parseFragranceInput({ name: "X", uses: "spray", url: "esempio.it" }).ok).toBe(false);
  });

  it("grammi: zero e virgola validi", () => {
    expect(parseGrams("0")).toBe(0);
    expect(parseGrams("12,5")).toBe(12.5);
    expect(parseGrams(" 240 ")).toBe(240);
    expect(parseGrams("-3")).toBeNull();
    expect(parseGrams("abc")).toBeNull();
    expect(parseGrams("1,2345")).toBeNull();
    expect(parseGrams("")).toBeNull();
  });

  it("uso e tipo del prodotto", () => {
    expect(fitsKind("candele", "candela")).toBe(true);
    expect(fitsKind("candele", "spray")).toBe(false);
    expect(fitsKind("spray", "spray")).toBe(true);
    expect(fitsKind("entrambi", "candela")).toBe(true);
    expect(fitsKind("spray", "altro")).toBe(true);
  });
});
```

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/fragrances.test.ts`
Expected: FAIL, modulo `./fragrances` mancante.

- [ ] **Step 3: Implementa** `src/lib/product-kinds.ts`

```ts
/** Tipo di prodotto di una formula (Step 43): serve a proporre solo le fragranze adatte. */
export const PRODUCT_KINDS = ["candela", "spray", "altro"] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];

export const KIND_LABELS: Record<ProductKind, string> = {
  candela: "Candela",
  spray: "Spray",
  altro: "Altro",
};

export const isProductKind = (v: unknown): v is ProductKind =>
  typeof v === "string" && (PRODUCT_KINDS as readonly string[]).includes(v);
```

e `src/lib/fragrances.ts`

```ts
import { z } from "zod";
import type { Parsed } from "./costs";
import type { ProductKind } from "./product-kinds";

/** Archivio fragranze (Step 43): nome in cassa, nome del fornitore, uso, giacenza in grammi. */
export const FRAGRANCE_USES = ["candele", "spray", "entrambi"] as const;
export type FragranceUse = (typeof FRAGRANCE_USES)[number];

export const USE_LABELS: Record<FragranceUse, string> = {
  candele: "Candele",
  spray: "Spray",
  entrambi: "Candele e spray",
};

export interface Fragrance {
  id: number;
  name: string;
  original_name: string | null;
  supplier: string | null;
  url: string | null;
  uses: FragranceUse;
  stock_g: number;
  note: string | null;
  updated_at: string;
  updated_by: number | null;
}

export interface FragranceInput {
  name: string;
  originalName: string | null;
  supplier: string | null;
  url: string | null;
  uses: FragranceUse;
  note: string | null;
}

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const schema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome della fragranza").max(80, "Nome troppo lungo"),
  originalName: optionalText(120, "Nome originale troppo lungo"),
  supplier: optionalText(80, "Fornitore troppo lungo"),
  url: optionalText(500, "Link troppo lungo").refine(
    (v) => v === null || /^https?:\/\/\S+$/.test(v),
    "Il link deve iniziare con https://",
  ),
  uses: z.enum(FRAGRANCE_USES, { error: "Uso non valido" }),
  note: optionalText(1000, "Nota troppo lunga"),
});

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

export function parseFragranceInput(data: Record<string, unknown>): Parsed<FragranceInput> {
  const r = schema.safeParse({
    name: str(data.name),
    originalName: str(data.originalName),
    supplier: str(data.supplier),
    url: str(data.url),
    uses: str(data.uses),
    note: str(data.note),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  return { ok: true, value: r.data };
}

/** Giacenza scritta a mano ("0", "12,5") → grammi ≥ 0 con al massimo 3 decimali. */
export function parseGrams(text: string): number | null {
  const v = text.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(v)) return null;
  return Number(v);
}

/** La fragranza va bene per questo tipo di prodotto? ("altro" accetta tutto) */
export const fitsKind = (uses: FragranceUse, kind: ProductKind) =>
  kind === "altro" || uses === "entrambi" || (uses === "candele") === (kind === "candela");
```

- [ ] **Step 4: Lancia i test della logica**

Run: `npx vitest run src/lib/fragrances.test.ts`
Expected: PASS.

- [ ] **Step 5: Scrivi i test del repository** (`src/lib/fragrances-repo.test.ts`)

```ts
import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  deleteFragrance,
  listFragrances,
  saveFragrance,
  setFragranceStock,
} from "./fragrances-repo";

const input = {
  name: "Lavanda",
  originalName: "Lavender",
  supplier: "Fornitore A",
  url: "https://esempio.it/l",
  uses: "candele" as const,
  note: null,
};

describe("archivio fragranze su D1", () => {
  it("aggiunge, modifica, rifiuta i doppioni senza badare alle maiuscole", async () => {
    const db = createTestDb();
    expect(await saveFragrance(db, null, input, 1)).toBe("ok");
    expect(await saveFragrance(db, null, { ...input, name: "lavanda" }, 1)).toBe("duplicate");
    expect(await saveFragrance(db, null, { ...input, name: "Ambra", uses: "entrambi" }, 1)).toBe(
      "ok",
    );
    const [ambra, lavanda] = await listFragrances(db);
    expect([ambra.name, lavanda.name]).toEqual(["Ambra", "Lavanda"]);
    expect(await saveFragrance(db, lavanda.id, { ...input, name: "Ambra" }, 1)).toBe("duplicate");
    expect(await saveFragrance(db, lavanda.id, { ...input, note: "ok" }, 1)).toBe("ok");
    expect(await saveFragrance(db, 999, input, 1)).toBe("missing");
    expect((await listFragrances(db))[1]).toMatchObject({
      name: "Lavanda",
      note: "ok",
      stock_g: 0,
    });
  });

  it("giacenza ed eliminazione", async () => {
    const db = createTestDb();
    await saveFragrance(db, null, input, 1);
    const [f] = await listFragrances(db);
    expect(await setFragranceStock(db, f.id, 12.5, 1)).toBe(true);
    expect(await setFragranceStock(db, f.id, 0, 1)).toBe(true);
    expect(await setFragranceStock(db, 999, 1, 1)).toBe(false);
    expect((await listFragrances(db))[0].stock_g).toBe(0);
    expect(await deleteFragrance(db, f.id)).toBe(true);
    expect(await deleteFragrance(db, f.id)).toBe(false);
    expect(await listFragrances(db)).toEqual([]);
  });
});
```

- [ ] **Step 6: Implementa** `src/lib/fragrances-repo.ts`

```ts
import type { D1Database } from "./db/d1";
import type { Fragrance, FragranceInput } from "./fragrances";

const now = () => new Date().toISOString();

export async function listFragrances(db: D1Database): Promise<Fragrance[]> {
  const r = await db
    .prepare("SELECT * FROM fragrances ORDER BY name COLLATE NOCASE")
    .all<Fragrance>();
  return r.results;
}

/** Nuova (id null) o modifica. Il nome è unico senza badare alle maiuscole. */
export async function saveFragrance(
  db: D1Database,
  id: number | null,
  v: FragranceInput,
  by: number | null,
): Promise<"ok" | "duplicate" | "missing"> {
  const dup = await db
    .prepare("SELECT 1 AS x FROM fragrances WHERE name = ? COLLATE NOCASE AND id IS NOT ?")
    .bind(v.name, id)
    .first();
  if (dup) return "duplicate";
  if (id === null) {
    await db
      .prepare(
        `INSERT INTO fragrances (name, original_name, supplier, url, uses, note, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(v.name, v.originalName, v.supplier, v.url, v.uses, v.note, now(), by)
      .run();
    return "ok";
  }
  const exists = await db.prepare("SELECT 1 AS x FROM fragrances WHERE id = ?").bind(id).first();
  if (!exists) return "missing";
  await db
    .prepare(
      `UPDATE fragrances SET name = ?, original_name = ?, supplier = ?, url = ?, uses = ?, note = ?,
         updated_at = ?, updated_by = ? WHERE id = ?`,
    )
    .bind(v.name, v.originalName, v.supplier, v.url, v.uses, v.note, now(), by, id)
    .run();
  return "ok";
}

export async function setFragranceStock(
  db: D1Database,
  id: number,
  grams: number,
  by: number | null,
): Promise<boolean> {
  const exists = await db.prepare("SELECT 1 AS x FROM fragrances WHERE id = ?").bind(id).first();
  if (!exists) return false;
  await db
    .prepare("UPDATE fragrances SET stock_g = ?, updated_at = ?, updated_by = ? WHERE id = ?")
    .bind(Math.round(grams * 1000) / 1000, now(), by, id)
    .run();
  return true;
}

/** Le righe del piano che la usavano restano, senza fragranza (ON DELETE SET NULL). */
export async function deleteFragrance(db: D1Database, id: number): Promise<boolean> {
  const exists = await db.prepare("SELECT 1 AS x FROM fragrances WHERE id = ?").bind(id).first();
  if (!exists) return false;
  await db.prepare("DELETE FROM fragrances WHERE id = ?").bind(id).run();
  return true;
}
```

- [ ] **Step 7: Lancia i test**

Run: `npx vitest run src/lib/fragrances.test.ts src/lib/fragrances-repo.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
npm test >/dev/null && git add src/lib/product-kinds.ts src/lib/fragrances*.ts && git commit -m "Step 43: archivio fragranze (logica e repository)"
```

---

### Task 3: Costi senza righe generiche, tipo del prodotto

**Files:**

- Modify: `src/lib/costs.ts`, `src/lib/costs-repo.ts`, `src/lib/material-categories.ts`
- Test: `src/lib/costs.test.ts`, `src/lib/costs-repo.test.ts`

**Interfaces:**

- Consumes: `ProductKind`, `isProductKind` (Task 2).
- Produces:
  - `CostProduct.kind: ProductKind`
  - `CostItemInput = { name: string; unit: CostUnit; packQty: number; packPriceCents: number; note: string | null }` (niente categoria, fornitore, link)
  - `FormulaLine = { itemId: number; qty: number }`; `FormulaInput = { name: string; description: string | null; kind: ProductKind; lines: FormulaLine[] }`; `CostProductInput = CostProductHead & { kind: ProductKind; lines: FormulaLine[] }`
  - `parseFormulaInput(data: { name; description; kind; lines: { itemId: unknown; qty: unknown }[] })`
  - `isFragranceItem(item: Pick<CostItem, "category">): boolean` (= `category === "fragranza"`)
  - `fragranceItem(items: readonly CostItem[]): CostItem | null` (la voce con `code === "fragranza"`, altrimenti la prima con categoria fragranza)
  - `deleteCostItem(db, id): Promise<"ok" | "used" | "locked">`
  - `AnalyzedLine` senza `category`; `key` = `i:<id>`.
  - Tolti: `categoryCost`, `CategoryCost`, `GENERIC_CATEGORIES`, `CATEGORY_DEFAULT_UNIT`.

- [ ] **Step 1: Aggiorna i test di `costs.test.ts`**

Togli `categoryCost` dall'import e il `describe` sulla media di categoria (righe ~265-322: "categoryCost", "l'analisi usa la media per la riga fragranza" e il test con la sola riga generica). Togli `category` dagli oggetti `CostItemInput` attesi e dagli input di `parseCostItemInput` (il test `category: "boh"` va tolto). Sostituisci il blocco di `parseFormulaInput` con:

```ts
it("formula: righe su voci, tipo, righe vuote ignorate, doppioni rifiutati", () => {
  expect(
    parseFormulaInput({
      name: "Candela",
      description: "",
      kind: "candela",
      lines: [
        { itemId: 1, qty: "150,5" },
        { itemId: 2, qty: "18,5" },
        { itemId: 3, qty: "" },
      ],
    }),
  ).toEqual({
    ok: true,
    value: {
      name: "Candela",
      description: null,
      kind: "candela",
      lines: [
        { itemId: 1, qty: 150.5 },
        { itemId: 2, qty: 18.5 },
      ],
    },
  });
  const two = [
    { itemId: 1, qty: "1" },
    { itemId: 1, qty: "2" },
  ];
  expect(parseFormulaInput({ name: "C", description: "", kind: "candela", lines: two }).ok).toBe(
    false,
  );
  expect(
    parseFormulaInput({ name: "C", description: "", kind: "boh", lines: [{ itemId: 1, qty: "1" }] })
      .ok,
  ).toBe(false);
  expect(parseFormulaInput({ name: "C", description: "", kind: "altro", lines: [] }).ok).toBe(
    false,
  );
});

it("la voce Fragranza conta come una voce qualsiasi nei costi", () => {
  const items = [
    item({ id: 1, name: "Cera", unit: "g", pack_qty: 1000, pack_price_cents: 1000 }),
    item({
      id: 2,
      name: "Fragranza",
      unit: "g",
      pack_qty: 100,
      pack_price_cents: 1268,
      category: "fragranza",
      code: "fragranza",
    }),
  ];
  const recipe = [
    { product_id: 7, item_id: 1, category: null, qty: 200 },
    { product_id: 7, item_id: 2, category: null, qty: 16.4 },
  ];
  const a = analyzeProduct(product({ id: 7, sale_price_cents: 2000 }), recipe, items, settings);
  expect(a.costCents).toBe(200 + 208); // 16,4 g × 12,68 cent/g = 207,95 → 208
  expect(a.lines.map((l) => l.key)).toEqual(["i:2", "i:1"]);
  expect(fragranceItem(items)?.id).toBe(2);
});
```

Se nel file gli helper si chiamano diversamente da `item(...)`, `product(...)`, `settings`, usa quelli esistenti (sono definiti in cima a `costs.test.ts`) aggiungendo `kind: "altro"` al prodotto di esempio. Aggiungi `fragranceItem` all'import.

**Attenzione:** dopo la 0026 ogni database di test contiene già la voce Fragranza (`code = 'fragranza'`): aggiorna le aspettative dei test esistenti che contano o elencano le voci di `getCostData` (anche in `costs-repo.test.ts`), aggiungendola o filtrandola con `isFragranceItem`.

In `costs-repo.test.ts`: togli `category` da `CostItemInput` di esempio, `onItem = (itemId: number, qty: number) => ({ itemId, qty })`, sostituisci le righe generiche `{ itemId: null, category: "fragranza", qty: 2 }` con una riga su una voce creata nel test con `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, updated_at) VALUES ('fragranza', 'Fragranza', 'fragranza', 'g', 100, 1268, 'x')` (attenzione: dopo la 0026 la voce esiste già nel database di test: usa `SELECT id FROM cost_items WHERE code = 'fragranza'`), aggiungi `kind: "candela"` ai `FormulaInput`/`CostProductInput` e aggiungi:

```ts
it("la voce Fragranza non si elimina, le voci usate nemmeno", async () => {
  const db = createTestDb();
  const fragranza = db.raw.prepare("SELECT id FROM cost_items WHERE code = 'fragranza'").get() as {
    id: number;
  };
  expect(await deleteCostItem(db, fragranza.id)).toBe("locked");
  await addCostItem(
    db,
    { name: "Legno", unit: "pz", packQty: 1, packPriceCents: 10, note: null },
    null,
  );
  const legno = (await getCostData(db)).items.find((i) => i.name === "Legno")!;
  await createCostProduct(
    db,
    {
      name: "P",
      description: null,
      salePriceCents: 100,
      kind: "altro",
      lines: [{ itemId: legno.id, qty: 1 }],
    },
    null,
  );
  expect(await deleteCostItem(db, legno.id)).toBe("used");
  expect((await getCostData(db)).products[0].kind).toBe("altro");
});
```

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/costs.test.ts src/lib/costs-repo.test.ts`
Expected: FAIL (tipi e funzioni mancanti).

- [ ] **Step 3: Modifica `src/lib/material-categories.ts`**

Togli `CATEGORY_DEFAULT_UNIT`, `GENERIC_CATEGORIES` e l'import di `CostUnit`. Resta solo l'elenco usato dal CHECK di D1:

```ts
/** Categorie delle voci di costo (Step 42). Dallo Step 43 conta solo "fragranza" (la voce Fragranza). */
export const MATERIAL_CATEGORIES = ["fragranza", "packaging", "accessori", "altro"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];
```

Poi `grep -rn "CATEGORY_LABELS\|CATEGORY_DEFAULT_UNIT\|GENERIC_CATEGORIES\|isMaterialCategory" src` e togli gli usi rimasti fuori dai file che la Task 8 elimina.

- [ ] **Step 4: Modifica `src/lib/costs.ts`**

1. Import: sostituisci l'import da `./material-categories` con `import type { MaterialCategory } from "./material-categories";` e aggiungi `import { isProductKind, type ProductKind } from "./product-kinds";`.
2. In `CostProduct` aggiungi `kind: ProductKind;` dopo `sort`.
3. Togli `CategoryCost` e `categoryCost` (righe ~86-109).
4. Aggiungi dopo `lineCostCents`:

```ts
/** La voce che rappresenta la fragranza nelle formule (Step 43). */
export const isFragranceItem = (item: Pick<CostItem, "category">) => item.category === "fragranza";

export const fragranceItem = (items: readonly CostItem[]): CostItem | null =>
  items.find((i) => i.code === "fragranza") ?? items.find(isFragranceItem) ?? null;
```

5. In `AnalyzedLine` togli `category` e aggiorna il commento di `key` in `"i:<id>" della voce`; togli `warning` solo se nessun componente lo legge (`grep -n warning "src/app/(cassa)/margini/product-card.tsx"`); se è letto, tienilo e mettilo sempre a `null`.
6. In `analyzeProduct` sostituisci il `flatMap` con:

```ts
const raw = recipe
  .filter((l) => l.product_id === product.id && l.item_id !== null)
  .flatMap((l): Omit<AnalyzedLine, "sharePct">[] => {
    const item = byId.get(l.item_id as number);
    if (!item) return [];
    return [
      {
        key: `i:${item.id}`,
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        qty: l.qty,
        costCents: lineCostCents(item, l.qty),
        warning: null,
      },
    ];
  });
```

7. `itemSchema`: togli `category`, `supplier`, `url`. `CostItemInput` = `{ name; unit; packQty; packPriceCents; note }`. `parseCostItemInput` di conseguenza (`const { name, unit, note } = r.data; return { ok: true, value: { name, unit, packQty, packPriceCents, note } };`).
8. Formule:

```ts
export interface FormulaLine {
  itemId: number;
  qty: number;
}

export interface FormulaInput {
  name: string;
  description: string | null;
  kind: ProductKind;
  lines: FormulaLine[];
}

/** Nuova formula: testata con prezzo + tipo + righe. */
export type CostProductInput = CostProductHead & { kind: ProductKind; lines: FormulaLine[] };

/** Nome, descrizione, tipo e righe di una formula. Righe con quantità vuota = riga tolta. */
export function parseFormulaInput(data: {
  name: unknown;
  description: unknown;
  kind: unknown;
  lines: { itemId?: unknown; qty: unknown }[];
}): Parsed<FormulaInput> {
  const head = productHeadSchema.safeParse({
    name: str(data.name),
    description: str(data.description),
  });
  if (!head.success) return { ok: false, error: head.error.issues[0].message };
  if (!isProductKind(data.kind)) return { ok: false, error: "Tipo di prodotto non valido." };
  const lines: FormulaLine[] = [];
  const seen = new Set<number>();
  for (const l of data.lines) {
    if (str(l.qty).trim() === "") continue;
    const qty = parseQty(str(l.qty));
    if (qty === null) return { ok: false, error: "Quantità non valida: usa per esempio 182,26." };
    const itemId = Number(l.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) return { ok: false, error: "Voce non valida." };
    if (seen.has(itemId)) {
      return { ok: false, error: "La stessa voce compare due volte nella formula." };
    }
    seen.add(itemId);
    lines.push({ itemId, qty });
  }
  if (lines.length === 0) return { ok: false, error: "La formula deve avere almeno una riga." };
  return { ok: true, value: { ...head.data, kind: data.kind, lines } };
}
```

9. `RecipeLine` resta com'è (la colonna `category` esiste ancora, sempre `null`).

- [ ] **Step 5: Modifica `src/lib/costs-repo.ts`**

```ts
export async function addCostItem(db: D1Database, v: CostItemInput, by: number | null) {
  await db
    .prepare(
      `INSERT INTO cost_items (name, category, unit, pack_qty, pack_price_cents, note, updated_at, updated_by)
       VALUES (?, 'altro', ?, ?, ?, ?, ?, ?)`,
    )
    .bind(v.name, v.unit, v.packQty, v.packPriceCents, v.note, now(), by)
    .run();
}

/** Categoria, fornitore, link e giacenza non si toccano (restano nella tabella, non usati). */
export async function updateCostItem(
  db: D1Database,
  id: number,
  v: CostItemInput,
  by: number | null,
) {
  await db
    .prepare(
      `UPDATE cost_items SET name = ?, unit = ?, pack_qty = ?, pack_price_cents = ?, note = ?,
       updated_at = ?, updated_by = ? WHERE id = ?`,
    )
    .bind(v.name, v.unit, v.packQty, v.packPriceCents, v.note, now(), by, id)
    .run();
}

/** Elimina una voce se nessuna formula la usa; la voce Fragranza non si elimina mai. */
export async function deleteCostItem(
  db: D1Database,
  id: number,
): Promise<"ok" | "used" | "locked"> {
  const row = await db
    .prepare("SELECT category FROM cost_items WHERE id = ?")
    .bind(id)
    .first<{ category: string }>();
  if (row?.category === "fragranza") return "locked";
  const used = await db
    .prepare("SELECT 1 AS x FROM cost_recipe_lines WHERE item_id = ? LIMIT 1")
    .bind(id)
    .first();
  if (used) return "used";
  await db.batch([
    db.prepare("DELETE FROM material_movements WHERE item_id = ?").bind(id),
    db
      .prepare("UPDATE productions SET fragrance_item_id = NULL WHERE fragrance_item_id = ?")
      .bind(id),
    db.prepare("DELETE FROM cost_items WHERE id = ?").bind(id),
  ]);
  return "ok";
}
```

`recipeInserts`: solo il ramo su voce (`lines.map((l) => db.prepare(...).bind(l.qty, productWhere.value, l.itemId))`).
`createCostProduct`: aggiungi `kind` all'INSERT (`INSERT INTO cost_products (code, name, description, sale_price_cents, kind, sort, …)` con `v.kind`).
`updateFormula`: `UPDATE cost_products SET name = ?, description = ?, kind = ?, updated_at = ?, updated_by = ? WHERE id = ?` con `v.kind`.
`deleteCostProduct`: resta il controllo su `productions` (le righe del piano se ne vanno con ON DELETE CASCADE). Il risultato `false` ora significa "usato da una produzione registrata in passato": lascia il messaggio esistente.

- [ ] **Step 6: Lancia i test e il controllo dei tipi**

Run: `npx vitest run src/lib/costs.test.ts src/lib/costs-repo.test.ts && npm run typecheck`
Expected: i test PASS. `typecheck` fallisce solo nei file che la Task 8 elimina o rifà (`src/lib/materials*.ts`, `src/app/(cassa)/produzione/*`) e nelle azioni di Margini (Task 6): annota l'elenco, non correggerli qui.

- [ ] **Step 7: Commit**

```bash
npx vitest run src/lib/costs.test.ts src/lib/costs-repo.test.ts >/dev/null && git add src/lib/costs.ts src/lib/costs-repo.ts src/lib/material-categories.ts src/lib/costs*.test.ts && git commit -m "Step 43: costi senza righe generiche, tipo del prodotto, Fragranza non eliminabile"
```

---

### Task 4: Calcolatore, riepilogo del piano e consigli (logica pura)

**Files:**

- Create: `src/lib/production-plan.ts`
- Test: `src/lib/production-plan.test.ts`

**Interfaces:**

- Consumes: `CostItem`, `CostProduct`, `RecipeLine`, `isFragranceItem`, `Parsed`, `parseQty` (Task 3); `Fragrance`, `fitsKind` (Task 2).
- Produces:
  - `ceilUnit(x: number): number`
  - `interface PlanRow { id: number; product_id: number; fragrance_id: number | null; qty: number }`
  - `fragrancePerPiece(productId: number, recipe: readonly RecipeLine[], items: readonly CostItem[]): number | null`
  - `fragrancesFor(product: CostProduct, fragrances: readonly Fragrance[]): Fragrance[]`
  - `interface ItemNeed { item: CostItem; need: number; packs: number }`
  - `interface Calculation { fragrance: { fragrance: Fragrance; need: number; stock: number; missing: number } | null; items: ItemNeed[] }`
  - `calculate(productId: number, fragranceId: number | null, qty: number, d: PlanData): Parsed<Calculation>`
  - `interface PlanData { products: readonly CostProduct[]; recipe: readonly RecipeLine[]; items: readonly CostItem[]; fragrances: readonly Fragrance[] }`
  - `interface FragranceNeed { fragrance: Fragrance; need: number; stock: number; missing: number }`
  - `interface PlanSummary { fragrances: FragranceNeed[]; items: ItemNeed[]; errors: string[] }`
  - `planSummary(rows: readonly PlanRow[], d: PlanData): PlanSummary`
  - `interface CanMakeRow { fragrance: Fragrance; product: CostProduct; pieces: number }`
  - `whatYouCanMake(d: PlanData): CanMakeRow[]`
  - `leftovers(d: PlanData): CanMakeRow[]` (pezzi 0–3 del prodotto compatibile che ne usa meno)
  - `MAX_PIECES = 9999`; `parsePlanInput(data: { productId: unknown; fragranceId: unknown; qty: unknown }): Parsed<{ productId: number; fragranceId: number | null; qty: number }>`

- [ ] **Step 1: Scrivi i test**

```ts
import { describe, expect, it } from "vitest";
import type { CostItem, CostProduct, RecipeLine } from "./costs";
import type { Fragrance } from "./fragrances";
import {
  calculate,
  ceilUnit,
  fragrancesFor,
  leftovers,
  parsePlanInput,
  planSummary,
  whatYouCanMake,
  type PlanData,
} from "./production-plan";

// Valori di esempio, non dati veri
const item = (
  id: number,
  name: string,
  unit: CostItem["unit"],
  packQty: number,
  category = "altro",
): CostItem => ({
  id,
  code: category === "fragranza" ? "fragranza" : null,
  name,
  unit,
  pack_qty: packQty,
  pack_price_cents: 100,
  supplier: null,
  url: null,
  note: null,
  category: category as CostItem["category"],
  stock_qty: 0,
  updated_at: "x",
  updated_by: null,
});
const product = (id: number, name: string, kind: CostProduct["kind"]): CostProduct => ({
  id,
  code: null,
  name,
  description: null,
  sale_price_cents: 2000,
  sort: id,
  kind,
  updated_at: "x",
  updated_by: null,
});
const frag = (id: number, name: string, uses: Fragrance["uses"], stock: number): Fragrance => ({
  id,
  name,
  original_name: null,
  supplier: `Fornitore ${id}`,
  url: null,
  uses,
  stock_g: stock,
  note: null,
  updated_at: "x",
  updated_by: null,
});

const items = [
  item(1, "Cera", "g", 5000),
  item(2, "Fragranza", "g", 100, "fragranza"),
  item(3, "Bicchiere", "pz", 6),
  item(4, "Alcool", "g", 9684),
  item(5, "Stick", "stick", 1),
];
const products = [
  product(10, "Candela", "candela"),
  product(11, "Spray", "spray"),
  product(12, "Palo", "altro"),
];
const recipe: RecipeLine[] = [
  { product_id: 10, item_id: 1, category: null, qty: 180.5 },
  { product_id: 10, item_id: 2, category: null, qty: 16.4 },
  { product_id: 10, item_id: 3, category: null, qty: 1 },
  { product_id: 11, item_id: 4, category: null, qty: 152 },
  { product_id: 11, item_id: 2, category: null, qty: 23 },
  { product_id: 12, item_id: 5, category: null, qty: 3 },
];
const fragrances = [
  frag(1, "Lavanda", "candele", 50),
  frag(2, "Mare", "spray", 0),
  frag(3, "Bosco", "entrambi", 40),
  frag(4, "Ambra", "candele", 8),
];
const d: PlanData = { products, recipe, items, fragrances };

describe("calcolatore", () => {
  it("arrotonda per eccesso", () => {
    expect(ceilUnit(3.0000000000000004)).toBe(3);
    expect(ceilUnit(3.01)).toBe(4);
  });

  it("filtra le fragranze per tipo di prodotto", () => {
    expect(fragrancesFor(products[0], fragrances).map((f) => f.name)).toEqual([
      "Ambra",
      "Bosco",
      "Lavanda",
    ]);
    expect(fragrancesFor(products[1], fragrances).map((f) => f.name)).toEqual(["Bosco", "Mare"]);
  });

  it("6 candele Lavanda: fragranza dalla giacenza, il resto in totale e confezioni", () => {
    const r = calculate(10, 1, 6, d);
    expect(r).toEqual({
      ok: true,
      value: {
        fragrance: { fragrance: fragrances[0], need: 99, stock: 50, missing: 49 }, // 16,4 × 6 = 98,4 → 99
        items: [
          { item: items[2], need: 6, packs: 1 },
          { item: items[0], need: 1083, packs: 1 }, // 180,5 × 6 = 1083
        ],
      },
    });
  });

  it("errori: fragranza mancante, sbagliata, prodotto senza formula", () => {
    expect(calculate(10, null, 1, d)).toEqual({ ok: false, error: "Scegli la fragranza." });
    expect(calculate(10, 99, 1, d)).toEqual({ ok: false, error: "Fragranza non trovata." });
    expect(calculate(10, 2, 1, d)).toEqual({ ok: false, error: "Mare non è adatta a Candela." });
    expect(calculate(99, null, 1, d)).toEqual({ ok: false, error: "Prodotto non trovato." });
    expect(calculate(12, null, 2, d)).toMatchObject({ ok: true, value: { fragrance: null } });
  });

  it("valida l'input del piano", () => {
    expect(parsePlanInput({ productId: 10, fragranceId: "3", qty: "6" })).toEqual({
      ok: true,
      value: { productId: 10, fragranceId: 3, qty: 6 },
    });
    expect(parsePlanInput({ productId: 12, fragranceId: "", qty: "2" })).toEqual({
      ok: true,
      value: { productId: 12, fragranceId: null, qty: 2 },
    });
    expect(parsePlanInput({ productId: 10, fragranceId: "", qty: "0" }).ok).toBe(false);
    expect(parsePlanInput({ productId: 10, fragranceId: "", qty: "1,5" }).ok).toBe(false);
    expect(parsePlanInput({ productId: 10, fragranceId: "", qty: "10000" }).ok).toBe(false);
    expect(parsePlanInput({ productId: "x", fragranceId: "", qty: "1" }).ok).toBe(false);
  });
});

describe("riepilogo del piano", () => {
  it("somma le righe, calcola quanto manca e raccoglie gli errori", () => {
    const s = planSummary(
      [
        { id: 1, product_id: 10, fragrance_id: 3, qty: 2 }, // Bosco 32,8 g
        { id: 2, product_id: 11, fragrance_id: 3, qty: 1 }, // Bosco 23 g
        { id: 3, product_id: 12, fragrance_id: null, qty: 2 },
        { id: 4, product_id: 10, fragrance_id: null, qty: 1 }, // fragranza eliminata
        { id: 5, product_id: 99, fragrance_id: null, qty: 1 },
      ],
      d,
    );
    expect(s.fragrances).toEqual([{ fragrance: fragrances[2], need: 56, stock: 40, missing: 16 }]);
    expect(s.items.map((i) => [i.item.name, i.need, i.packs])).toEqual([
      ["Alcool", 152, 1],
      ["Bicchiere", 2, 1],
      ["Cera", 361, 1],
      ["Stick", 6, 6],
    ]);
    expect(s.errors).toEqual([
      "Candela: fragranza eliminata, scegline un'altra.",
      "Una riga del piano usa un prodotto che non esiste più.",
    ]);
  });

  it("niente manca se la giacenza basta", () => {
    const s = planSummary([{ id: 1, product_id: 10, fragrance_id: 1, qty: 3 }], d);
    expect(s.fragrances[0]).toMatchObject({ need: 50, stock: 50, missing: 0 }); // 49,2 → 50
  });
});

describe("consigli", () => {
  it("cosa puoi fare con quello che hai", () => {
    expect(whatYouCanMake(d).map((r) => [r.fragrance.name, r.product.name, r.pieces])).toEqual([
      ["Lavanda", "Candela", 3],
      ["Bosco", "Candela", 2],
      ["Bosco", "Spray", 1],
    ]);
  });

  it("fondi da finire: meno di 4 pezzi del prodotto che ne usa meno", () => {
    expect(leftovers(d).map((r) => [r.fragrance.name, r.product.name, r.pieces])).toEqual([
      ["Ambra", "Candela", 0],
      ["Bosco", "Candela", 2],
      ["Lavanda", "Candela", 3],
    ]);
  });
});
```

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/production-plan.test.ts`
Expected: FAIL, modulo mancante.

- [ ] **Step 3: Implementa `src/lib/production-plan.ts`**

```ts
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
```

- [ ] **Step 4: Lancia i test**

Run: `npx vitest run src/lib/production-plan.test.ts`
Expected: PASS. Se un numero atteso nei test non torna, ricontrolla il conto a mano nel commento del test prima di cambiare il codice.

- [ ] **Step 5: Commit**

```bash
npx vitest run src/lib/production-plan.test.ts >/dev/null && git add src/lib/production-plan*.ts && git commit -m "Step 43: calcolatore, riepilogo del piano e consigli"
```

---

### Task 5: Piano salvato su D1

**Files:**

- Create: `src/lib/production-plan-repo.ts`
- Test: `src/lib/production-plan-repo.test.ts`

**Interfaces:**

- Consumes: `PlanRow`, `MAX_PIECES` (Task 4).
- Produces: `getPlan(db): Promise<PlanRow[]>` (ordine di inserimento); `addToPlan(db, productId, fragranceId: number | null, qty, by): Promise<void>` (somma se la combinazione c'è, max `MAX_PIECES`); `setPlanQty(db, id, qty, by): Promise<boolean>`; `removePlanRow(db, id): Promise<void>`; `clearPlan(db): Promise<void>`.

- [ ] **Step 1: Scrivi i test**

```ts
import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import { addToPlan, clearPlan, getPlan, removePlanRow, setPlanQty } from "./production-plan-repo";

function seeded() {
  const db = createTestDb();
  db.raw.exec(
    `INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('Candela', 1, 'x'), ('Palo', 1, 'x');
     INSERT INTO fragrances (name, updated_at) VALUES ('Lavanda', 'x');`,
  );
  return db;
}
const rows = async (db: ReturnType<typeof createTestDb>) =>
  (await getPlan(db)).map((r) => [r.product_id, r.fragrance_id, r.qty]);

describe("piano di produzione su D1", () => {
  it("Aggiungi somma sulla stessa combinazione, anche senza fragranza", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 6, 1);
    await addToPlan(db, 1, 1, 4, 1);
    await addToPlan(db, 2, null, 2, 1);
    await addToPlan(db, 2, null, 3, 1);
    expect(await rows(db)).toEqual([
      [1, 1, 10],
      [2, null, 5],
    ]);
  });

  it("la somma non supera 9999", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 9000, 1);
    await addToPlan(db, 1, 1, 9000, 1);
    expect(await rows(db)).toEqual([[1, 1, 9999]]);
  });

  it("cambia pezzi, togli, svuota", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 6, 1);
    await addToPlan(db, 2, null, 2, 1);
    const [a, b] = await getPlan(db);
    expect(await setPlanQty(db, a.id, 3, 1)).toBe(true);
    expect(await setPlanQty(db, 999, 3, 1)).toBe(false);
    await removePlanRow(db, b.id);
    expect(await rows(db)).toEqual([[1, 1, 3]]);
    await clearPlan(db);
    expect(await getPlan(db)).toEqual([]);
  });

  it("fragranza eliminata: la riga resta senza fragranza", async () => {
    const db = seeded();
    await addToPlan(db, 1, 1, 6, 1);
    db.raw.exec("DELETE FROM fragrances WHERE id = 1");
    expect(await rows(db)).toEqual([[1, null, 6]]);
  });
});
```

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/production-plan-repo.test.ts`
Expected: FAIL, modulo mancante.

- [ ] **Step 3: Implementa `src/lib/production-plan-repo.ts`**

```ts
import type { D1Database } from "./db/d1";
import { MAX_PIECES, type PlanRow } from "./production-plan";

/** Piano di produzione condiviso (Step 43): uno solo, per Andrea e Gilda. */
const now = () => new Date().toISOString();

export async function getPlan(db: D1Database): Promise<PlanRow[]> {
  const r = await db
    .prepare("SELECT id, product_id, fragrance_id, qty FROM production_plan ORDER BY id")
    .all<PlanRow>();
  return r.results;
}

/** Aggiunge i pezzi; se la combinazione c'è già li somma (anche senza fragranza: NULL ≠ NULL nell'UNIQUE). */
export async function addToPlan(
  db: D1Database,
  productId: number,
  fragranceId: number | null,
  qty: number,
  by: number | null,
) {
  const at = now();
  const existing = await db
    .prepare("SELECT id FROM production_plan WHERE product_id = ? AND fragrance_id IS ?")
    .bind(productId, fragranceId)
    .first<{ id: number }>();
  if (existing) {
    await db
      .prepare(
        `UPDATE production_plan SET qty = MIN(qty + ?, ?), updated_at = ?, updated_by = ? WHERE id = ?`,
      )
      .bind(qty, MAX_PIECES, at, by, existing.id)
      .run();
    return;
  }
  await db
    .prepare(
      `INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(productId, fragranceId, Math.min(qty, MAX_PIECES), at, by, at, by)
    .run();
}

export async function setPlanQty(db: D1Database, id: number, qty: number, by: number | null) {
  const exists = await db
    .prepare("SELECT 1 AS x FROM production_plan WHERE id = ?")
    .bind(id)
    .first();
  if (!exists) return false;
  await db
    .prepare("UPDATE production_plan SET qty = ?, updated_at = ?, updated_by = ? WHERE id = ?")
    .bind(qty, now(), by, id)
    .run();
  return true;
}

export async function removePlanRow(db: D1Database, id: number) {
  await db.prepare("DELETE FROM production_plan WHERE id = ?").bind(id).run();
}

export async function clearPlan(db: D1Database) {
  await db.prepare("DELETE FROM production_plan").run();
}
```

- [ ] **Step 4: Lancia i test**

Run: `npx vitest run src/lib/production-plan-repo.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
npx vitest run src/lib/production-plan-repo.test.ts >/dev/null && git add src/lib/production-plan-repo*.ts && git commit -m "Step 43: piano di produzione salvato"
```

---

### Task 6: Margini con le voci di costo modificabili

**Files:**

- Create: `src/app/(cassa)/margini/cost-items.tsx`
- Modify: `src/app/(cassa)/margini/actions.ts`, `src/app/(cassa)/margini/page.tsx`

**Interfaces:**

- Consumes: `parseCostItemInput`, `addCostItem`, `updateCostItem`, `deleteCostItem` (Task 3).
- Produces: azioni `saveCostItemAction(id: number | null, data: Record<string, string>): Promise<CostResult>` e `deleteCostItemAction(id: number): Promise<CostResult>`.

- [ ] **Step 1: Aggiungi le azioni in `margini/actions.ts`**

```ts
import { parseCostItemInput, parseCostProductHead, parseCostSettingsInput } from "@/lib/costs";
import {
  addCostItem,
  deleteCostItem,
  deleteCostProduct,
  updateCostItem,
  updateCostProductHead,
  updateCostSettings,
} from "@/lib/costs-repo";

/** Nuova voce di costo (id null) o modifica di nome, unità, confezione, prezzo e nota. */
export async function saveCostItemAction(
  id: number | null,
  data: Record<string, string>,
): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Voce non valida." };
  const parsed = parseCostItemInput(data);
  if (!parsed.ok) return parsed;
  const db = getDb();
  if (id === null) await addCostItem(db, parsed.value, me.id);
  else await updateCostItem(db, id, parsed.value, me.id);
  refresh();
  return { ok: true };
}

export async function deleteCostItemAction(id: number): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Voce non valida." };
  const r = await deleteCostItem(getDb(), id);
  if (r === "locked") {
    return { ok: false, error: "La voce Fragranza serve alle formule: non si può eliminare." };
  }
  if (r === "used")
    return { ok: false, error: "La voce è usata in una formula: toglila prima da lì." };
  refresh();
  return { ok: true };
}
```

Le azioni di Margini non usano `guarded`: allinea lo stile esistente del file (nessun `systemLog`) oppure, se lo aggiungi, fallo per tutte le azioni del file nello stesso modo di `produzione/actions.ts`.

- [ ] **Step 2: Crea `margini/cost-items.tsx`**

Componente client con l'elenco delle voci e un modulo di modifica nella riga. Riprende da `produzione/materials-list.tsx` (che la Task 8 elimina) `unitPrice` e il modulo, **senza** categoria, fornitore, link, giacenza, Arrivato e Usato per altro.

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  COST_UNITS,
  formatQty,
  isFragranceItem,
  qtyToInput,
  UNIT_LABELS,
  unitCostCents,
  type CostItem,
  type CostUnit,
} from "@/lib/costs";
import { centsToInput, formatEuro } from "@/lib/money";
import { deleteCostItemAction, saveCostItemAction } from "./actions";

/** Costo unitario leggibile: al kg o al litro per peso e volume, al pezzo per il resto. */
function unitPrice(item: CostItem): string {
  const u = unitCostCents(item);
  if (item.unit === "g") return `${formatEuro(Math.round(u * 1000))}/kg`;
  if (item.unit === "ml") return `${formatEuro(Math.round(u * 1000))}/L`;
  return `${formatEuro(Math.round(u))}/${UNIT_LABELS[item.unit]}`;
}

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";

/** Voci di costo: un costo per voce, valido per tutte le formule (Step 43). */
export function CostItems({ items, usedIds }: { items: CostItem[]; usedIds: number[] }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const used = new Set(usedIds);
  const close = () => setEditing(null);
  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-lg border border-linea bg-card">
        {items.map((item) => (
          <li key={item.id} className="border-t border-linea px-4 py-3 first:border-t-0">
            {editing === item.id ? (
              <ItemForm item={item} used={used.has(item.id)} onDone={close} />
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatQty(item.pack_qty)} {UNIT_LABELS[item.unit]} a{" "}
                    {formatEuro(item.pack_price_cents)} · {unitPrice(item)}
                    {item.note ? ` · ${item.note}` : ""}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start max-sm:h-10"
                  onClick={() => setEditing(item.id)}
                >
                  Modifica
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing === "new" ? (
        <div className="rounded-lg border border-linea bg-card p-4">
          <ItemForm item={null} used={false} onDone={close} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11 max-sm:w-full"
          onClick={() => setEditing("new")}
        >
          Nuova voce
        </Button>
      )}
    </div>
  );
}

function ItemForm({
  item,
  used,
  onDone,
}: {
  item: CostItem | null;
  used: boolean;
  onDone: () => void;
}) {
  const key = item?.id ?? "new";
  const [unit, setUnit] = useState<CostUnit>(item?.unit ?? "pz");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const field = (id: string) => `voce-${key}-${id}`;
  const locked = item !== null && isFragranceItem(item);

  const submit = (form: HTMLFormElement) =>
    start(async () => {
      const data = Object.fromEntries(
        [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
      );
      const r = await saveCostItemAction(item?.id ?? null, data);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(item ? "Voce aggiornata" : "Voce aggiunta");
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!item) return;
      const r = await deleteCostItemAction(item.id);
      if (!r.ok) {
        setError(r.error);
        setConfirmDelete(false);
        return;
      }
      toast.success("Voce eliminata");
      onDone();
    });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("name")}>Nome</Label>
        <Input id={field("name")} name="name" defaultValue={item?.name} maxLength={80} required />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("packQty")}>Quantità confezione</Label>
          <Input
            id={field("packQty")}
            name="packQty"
            inputMode="decimal"
            defaultValue={item ? qtyToInput(item.pack_qty) : "1"}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("unit")}>Unità</Label>
          <select
            id={field("unit")}
            name="unit"
            className={SELECT_CLASS}
            value={unit}
            onChange={(e) => setUnit(e.target.value as CostUnit)}
          >
            {COST_UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
          <Label htmlFor={field("packPrice")}>Prezzo confezione (€, IVA incl.)</Label>
          <Input
            id={field("packPrice")}
            name="packPrice"
            inputMode="decimal"
            defaultValue={item ? centsToInput(item.pack_price_cents) : ""}
            placeholder="37,97"
            required
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("note")}>
          Nota <span className="font-normal text-muted-foreground">(facoltativa)</span>
        </Label>
        <textarea
          id={field("note")}
          name="note"
          className={TEXTAREA_CLASS}
          defaultValue={item?.note ?? ""}
          maxLength={1000}
          rows={2}
        />
      </div>
      <p aria-live="polite" className={error ? ERROR_CLASS : "sr-only"}>
        {error ?? ""}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          Salva
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Annulla
        </Button>
        {item && !used && !locked ? (
          confirmDelete ? (
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
              Conferma eliminazione
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmDelete(true)}
            >
              Elimina
            </Button>
          )
        ) : null}
      </div>
    </form>
  );
}
```

Prima di salvare il file controlla in `materials-list.tsx` (versione su `main`) i nomi esatti delle classi e delle varianti di `Button` usati per "Elimina" e la riga d'errore, e allineali (es. se `variant="destructive"` non esiste, usa quella del vecchio modulo).

- [ ] **Step 3: Aggiorna `margini/page.tsx`**

Sostituisci la descrizione dell'intestazione e aggiungi la sezione delle voci prima delle schede:

```tsx
import { Page, PageHeader, Section } from "@/components/layout/page";
import { CostItems } from "./cost-items";
// …
  const usedIds = [...new Set(recipe.flatMap((l) => (l.item_id !== null ? [l.item_id] : [])))];
// …
      <PageHeader
        title="Margini"
        description={
          <>
            Costo di produzione di un pezzo, guadagno e margine sul prezzo di vendita. I costi delle
            voci li scrivi qui; le quantità vengono dalle formule di{" "}
            <Link href="/produzione#formule" className="underline underline-offset-2">
              Produzione
            </Link>
            . Importi IVA inclusa; spedizioni, etichette e commissioni escluse. I prezzi del negozio
            non vengono toccati.
          </>
        }
      />
      <Section
        id="voci"
        title="Voci di costo"
        description="Un costo per voce, uguale in tutte le formule. La Fragranza vale per qualsiasi profumo."
      >
        <CostItems items={items} usedIds={usedIds} />
      </Section>
```

Avvolgi le schede dei prodotti in una `Section` con `title="Prodotti"` al posto della `<section aria-label="Prodotti">` attuale, mantenendo la griglia. Aggiorna il commento in cima al file: "Costi scritti a mano qui, quantità dalle formule di Produzione (Step 43)".

- [ ] **Step 4: Controlla tipi e lint di questi file**

Run: `npx eslint "src/app/(cassa)/margini" && npm run typecheck 2>&1 | grep "margini" || true`
Expected: nessun errore nei file di `margini`.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(cassa)/margini" && git commit -m "Step 43: Margini con le voci di costo scritte a mano"
```

---

### Task 7: Pagina Fragranze e voce di menu

**Files:**

- Create: `src/app/(cassa)/fragranze/page.tsx`, `src/app/(cassa)/fragranze/actions.ts`, `src/app/(cassa)/fragranze/fragrance-list.tsx`
- Modify: `src/components/layout/main-nav.tsx`

**Interfaces:**

- Consumes: Task 2 (`listFragrances`, `saveFragrance`, `setFragranceStock`, `deleteFragrance`, `parseFragranceInput`, `parseGrams`, `USE_LABELS`, `FRAGRANCE_USES`).
- Produces: azioni `saveFragranceAction(id: number | null, data: Record<string, string>)`, `setFragranceStockAction(id: number, grams: string)`, `deleteFragranceAction(id: number)`, tutte `Promise<{ ok: true } | { ok: false; error: string }>`.

- [ ] **Step 1: Azioni `fragranze/actions.ts`**

```ts
"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { parseFragranceInput, parseGrams } from "@/lib/fragrances";
import { deleteFragrance, saveFragrance, setFragranceStock } from "@/lib/fragrances-repo";
import { systemLog } from "@/lib/system-log";

export type FragranceResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: FragranceResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: FragranceResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

async function guarded(what: string, fn: () => Promise<FragranceResult>): Promise<FragranceResult> {
  try {
    return await fn();
  } catch (e) {
    await systemLog(getDb(), {
      level: "error",
      source: "server",
      message: `Fragranze: ${what} non riuscito`,
      detail: e instanceof Error ? e.message : String(e),
    }).catch(() => {});
    return FAILED;
  }
}

export async function saveFragranceAction(
  id: number | null,
  data: Record<string, string>,
): Promise<FragranceResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Fragranza non valida." };
  const parsed = parseFragranceInput(data);
  if (!parsed.ok) return parsed;
  return guarded("salvataggio fragranza", async () => {
    const r = await saveFragrance(getDb(), id, parsed.value, me.id);
    if (r === "duplicate") {
      return { ok: false, error: `Esiste già una fragranza chiamata «${parsed.value.name}».` };
    }
    if (r === "missing") return { ok: false, error: "Fragranza non trovata." };
    refresh();
    return { ok: true };
  });
}

export async function setFragranceStockAction(id: number, grams: string): Promise<FragranceResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Fragranza non valida." };
  const g = parseGrams(grams);
  if (g === null)
    return { ok: false, error: "Giacenza non valida: scrivi i grammi, per esempio 240." };
  return guarded("giacenza fragranza", async () => {
    if (!(await setFragranceStock(getDb(), id, g, me.id))) {
      return { ok: false, error: "Fragranza non trovata." };
    }
    refresh();
    return { ok: true };
  });
}

export async function deleteFragranceAction(id: number): Promise<FragranceResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Fragranza non valida." };
  return guarded("eliminazione fragranza", async () => {
    await deleteFragrance(getDb(), id);
    refresh();
    return { ok: true };
  });
}
```

- [ ] **Step 2: Elenco client `fragranze/fragrance-list.tsx`**

```tsx
"use client";

import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { qtyToInput } from "@/lib/costs";
import { FRAGRANCE_USES, USE_LABELS, type Fragrance, type FragranceUse } from "@/lib/fragrances";
import { cn } from "@/lib/utils";
import { deleteFragranceAction, saveFragranceAction, setFragranceStockAction } from "./actions";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";
type Filter = "tutte" | "candele" | "spray";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "tutte", label: "Tutte" },
  { key: "candele", label: "Candele" },
  { key: "spray", label: "Spray" },
];
const matchesFilter = (uses: FragranceUse, f: Filter) =>
  f === "tutte" || uses === "entrambi" || uses === f;

/** Archivio: ricerca, filtro per uso, giacenza che si salva da sola, modulo nella riga. */
export function FragranceList({ fragrances }: { fragrances: Fragrance[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("tutte");
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const q = query.trim().toLowerCase();
  const visible = fragrances.filter(
    (f) =>
      matchesFilter(f.uses, filter) &&
      (q === "" ||
        f.name.toLowerCase().includes(q) ||
        (f.original_name ?? "").toLowerCase().includes(q)),
  );
  const close = () => setEditing(null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          type="search"
          aria-label="Cerca una fragranza"
          placeholder="Cerca per nome o nome originale"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="sm:max-w-xs"
        />
        <div role="radiogroup" aria-label="Uso" className="flex gap-1">
          {FILTERS.map((f) => (
            <Button
              key={f.key}
              role="radio"
              aria-checked={filter === f.key}
              variant={filter === f.key ? "default" : "outline"}
              size="sm"
              className="max-sm:h-10 max-sm:flex-1"
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>
      <ul className="rounded-lg border border-linea bg-card">
        {visible.map((f) => (
          <li key={f.id} className="border-t border-linea px-4 py-3 first:border-t-0">
            {editing === f.id ? (
              <FragranceForm fragrance={f} onDone={close} />
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{f.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {[f.original_name, USE_LABELS[f.uses], f.supplier].filter(Boolean).join(" · ")}
                    {f.url ? (
                      <>
                        {" · "}
                        <a
                          href={f.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
                        >
                          pagina del prodotto
                          <ExternalLink aria-hidden className="size-3" />
                        </a>
                      </>
                    ) : null}
                  </span>
                  {f.note ? <span className="text-xs text-muted-foreground">{f.note}</span> : null}
                </div>
                <div className="flex items-start justify-between gap-3">
                  <StockInput fragrance={f} />
                  <Button
                    variant="outline"
                    size="sm"
                    className="max-sm:h-10"
                    onClick={() => setEditing(f.id)}
                  >
                    Modifica
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
        {visible.length === 0 ? (
          <li className="px-4 py-3 text-sm text-muted-foreground">
            {fragrances.length === 0
              ? "Nessuna fragranza: aggiungila qui sotto."
              : "Nessuna fragranza trovata."}
          </li>
        ) : null}
      </ul>
      {editing === "new" ? (
        <div className="rounded-lg border border-linea bg-card p-4">
          <FragranceForm fragrance={null} onDone={close} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11 max-sm:w-full"
          onClick={() => setEditing("new")}
        >
          Nuova fragranza
        </Button>
      )}
    </div>
  );
}

/** Grammi in casa: si salvano uscendo dal campo o con Invio, solo se cambiati. */
function StockInput({ fragrance }: { fragrance: Fragrance }) {
  const shown = qtyToInput(fragrance.stock_g);
  const [value, setValue] = useState(shown);
  const [synced, setSynced] = useState(shown);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [pending, start] = useTransition();
  if (synced !== shown) {
    setSynced(shown);
    setValue(shown);
  }
  const save = () => {
    if (value.trim() === shown) return;
    start(async () => {
      const r = await setFragranceStockAction(fragrance.id, value);
      if (!r.ok) {
        setStatus("error");
        toast.error(r.error);
        return;
      }
      setStatus("saved");
    });
  };
  return (
    <div className="flex shrink-0 flex-col items-start gap-0.5">
      <div className="flex items-center gap-1.5">
        <Input
          aria-label={`Grammi di ${fragrance.name} in casa`}
          inputMode="decimal"
          value={value}
          disabled={pending}
          onChange={(e) => {
            setValue(e.target.value);
            setStatus("idle");
          }}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className={cn(
            "w-24 text-right font-semibold tabular-nums",
            fragrance.stock_g <= 0 && "text-muted-foreground",
          )}
        />
        <span className="text-sm text-muted-foreground">g</span>
      </div>
      <span aria-live="polite" className="h-4 text-xs text-muted-foreground">
        {pending
          ? "Salvo…"
          : status === "saved"
            ? "Salvato"
            : status === "error"
              ? "Non salvato"
              : ""}
      </span>
    </div>
  );
}

function FragranceForm({
  fragrance: f,
  onDone,
}: {
  fragrance: Fragrance | null;
  onDone: () => void;
}) {
  const key = f?.id ?? "new";
  const field = (id: string) => `fragranza-${key}-${id}`;
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const submit = (form: HTMLFormElement) =>
    start(async () => {
      const data = Object.fromEntries(
        [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
      );
      const r = await saveFragranceAction(f?.id ?? null, data);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(f ? "Fragranza aggiornata" : "Fragranza aggiunta");
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!f) return;
      const r = await deleteFragranceAction(f.id);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success("Fragranza eliminata");
      onDone();
    });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("name")}>Come la chiami (nome in cassa)</Label>
          <Input id={field("name")} name="name" defaultValue={f?.name} maxLength={80} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("originalName")}>
            Nome originale <span className="font-normal text-muted-foreground">(facoltativo)</span>
          </Label>
          <Input
            id={field("originalName")}
            name="originalName"
            defaultValue={f?.original_name ?? ""}
            maxLength={120}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("supplier")}>
            Fornitore <span className="font-normal text-muted-foreground">(facoltativo)</span>
          </Label>
          <Input
            id={field("supplier")}
            name="supplier"
            defaultValue={f?.supplier ?? ""}
            maxLength={80}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("uses")}>Uso</Label>
          <select
            id={field("uses")}
            name="uses"
            className={SELECT_CLASS}
            defaultValue={f?.uses ?? "entrambi"}
          >
            {FRAGRANCE_USES.map((u) => (
              <option key={u} value={u}>
                {USE_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("url")}>
          Link al prodotto <span className="font-normal text-muted-foreground">(facoltativo)</span>
        </Label>
        <Input
          id={field("url")}
          name="url"
          type="url"
          defaultValue={f?.url ?? ""}
          maxLength={500}
          placeholder="https://"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("note")}>
          Note <span className="font-normal text-muted-foreground">(facoltative)</span>
        </Label>
        <textarea
          id={field("note")}
          name="note"
          className={TEXTAREA_CLASS}
          defaultValue={f?.note ?? ""}
          maxLength={1000}
          rows={2}
        />
      </div>
      <p aria-live="polite" className={error ? ERROR_CLASS : "sr-only"}>
        {error ?? ""}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          Salva
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Annulla
        </Button>
        {f ? (
          confirmDelete ? (
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
              Conferma eliminazione
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmDelete(true)}
            >
              Elimina
            </Button>
          )
        ) : null}
      </div>
    </form>
  );
}
```

Come in Task 6, allinea varianti di `Button` e classi a quelle del progetto.

- [ ] **Step 3: Pagina `fragranze/page.tsx`**

```tsx
import type { Metadata } from "next";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { listFragrances } from "@/lib/fragrances-repo";
import { FragranceList } from "./fragrance-list";

export const metadata: Metadata = { title: "Fragranze" };

/** Archivio delle fragranze (Step 43): nome in cassa, nome originale, fornitore, uso, giacenza. */
export default async function FragranzePage() {
  await connection();
  const fragrances = await listFragrances(getDb());
  const total = fragrances.reduce((s, f) => s + Math.max(0, f.stock_g), 0);
  return (
    <Page>
      <PageHeader
        title="Fragranze"
        description="Le fragranze che usi, con il fornitore e quanta ne hai in casa. I grammi si salvano da soli e servono a Produzione per dirti cosa manca e cosa puoi fare."
      />
      <Section
        id="archivio"
        title={`Archivio (${fragrances.length})`}
        description={`In casa: ${Math.round(total).toLocaleString("it-IT")} g in tutto.`}
      >
        <FragranceList fragrances={fragrances} />
      </Section>
    </Page>
  );
}
```

- [ ] **Step 4: Menu** in `src/components/layout/main-nav.tsx`, figli di Statistiche:

```ts
      { href: "/statistiche", label: "Statistiche" },
      { href: "/margini", label: "Margini" },
      { href: "/produzione", label: "Produzione" },
      { href: "/fragranze", label: "Fragranze" },
```

e aggiorna il commento sopra la sezione ("Dati di tutti i mercatini, margini, produzione e fragranze"). Se esiste un test del menu (`grep -rn "Produzione" src --include=*.test.ts`), aggiornalo.

- [ ] **Step 5: Lint e tipi di questi file**

Run: `npx eslint "src/app/(cassa)/fragranze" src/components/layout/main-nav.tsx`
Expected: nessun errore.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(cassa)/fragranze" src/components/layout/main-nav.tsx && git commit -m "Step 43: pagina Fragranze (archivio con giacenza e uso)"
```

---

### Task 8: Produzione rifatta

**Files:**

- Delete: `src/lib/materials.ts`, `src/lib/materials-repo.ts`, `src/lib/materials.test.ts`, `src/lib/materials-repo.test.ts`, `src/app/(cassa)/produzione/{getting-started,materials-list,movements-log,order-grid,producible-cards,production-form,production-panel,shopping-list-view}.tsx`
- Create: `src/app/(cassa)/produzione/{calculator,plan-view,hints,plan-summary-view}.tsx`, `src/lib/production-repo.ts`
- Modify: `src/app/(cassa)/produzione/{page.tsx,actions.ts,format.ts,formulas.tsx}`, `src/app/(cassa)/produzione/lista/page.tsx`

**Interfaces:**

- Consumes: Task 2–5.
- Produces:
  - `getProductionPageData(db): Promise<PlanData & { plan: PlanRow[]; settings… }>` in `src/lib/production-repo.ts` (= `getCostData` + `listFragrances` + `getPlan`).
  - Azioni: `addToPlanAction(data: { productId: number; fragranceId: string; qty: string })`, `setPlanQtyAction(id: number, qty: string)`, `removePlanRowAction(id: number)`, `clearPlanAction()`, `saveFormulaAction(id, data: FormulaForm)` (con `kind`), `deleteFormulaAction(id)`.

- [ ] **Step 1: Elimina il vecchio**

```bash
git rm src/lib/materials.ts src/lib/materials-repo.ts src/lib/materials.test.ts src/lib/materials-repo.test.ts \
  "src/app/(cassa)/produzione/getting-started.tsx" "src/app/(cassa)/produzione/materials-list.tsx" \
  "src/app/(cassa)/produzione/movements-log.tsx" "src/app/(cassa)/produzione/order-grid.tsx" \
  "src/app/(cassa)/produzione/producible-cards.tsx" "src/app/(cassa)/produzione/production-form.tsx" \
  "src/app/(cassa)/produzione/production-panel.tsx" "src/app/(cassa)/produzione/shopping-list-view.tsx"
```

- [ ] **Step 2: Dati della pagina** `src/lib/production-repo.ts`

```ts
import { getCostData, type CostData } from "./costs-repo";
import type { D1Database } from "./db/d1";
import type { Fragrance } from "./fragrances";
import { listFragrances } from "./fragrances-repo";
import type { PlanRow } from "./production-plan";
import { getPlan } from "./production-plan-repo";

export interface ProductionPageData extends CostData {
  fragrances: Fragrance[];
  plan: PlanRow[];
}

/** Tutto quello che serve a Produzione e alla pagina stampabile (Step 43). */
export async function getProductionPageData(db: D1Database): Promise<ProductionPageData> {
  const [cost, fragrances, plan] = await Promise.all([
    getCostData(db),
    listFragrances(db),
    getPlan(db),
  ]);
  return { ...cost, fragrances, plan };
}
```

- [ ] **Step 3: `format.ts`** – tieni solo `formatAmount` (togli `formatPacks` e l'import di `ShoppingRow`).

- [ ] **Step 4: Azioni `produzione/actions.ts`** (riscrivi il file)

```ts
"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { parseCostProductHead, parseFormulaInput } from "@/lib/costs";
import { createCostProduct, deleteCostProduct, updateFormula } from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";
import { calculate, MAX_PIECES, parsePlanInput } from "@/lib/production-plan";
import { addToPlan, clearPlan, removePlanRow, setPlanQty } from "@/lib/production-plan-repo";
import { getProductionPageData } from "@/lib/production-repo";
import { systemLog } from "@/lib/system-log";

export type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_LOGGED: ActionResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: ActionResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

async function guarded(what: string, fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (e) {
    await systemLog(getDb(), {
      level: "error",
      source: "server",
      message: `Produzione: ${what} non riuscito`,
      detail: e instanceof Error ? e.message : String(e),
    }).catch(() => {});
    return FAILED;
  }
}

/** Aggiunge al piano dopo aver ricontrollato prodotto e fragranza sul server. */
export async function addToPlanAction(data: {
  productId: number;
  fragranceId: string;
  qty: string;
}): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parsePlanInput(data);
  if (!parsed.ok) return parsed;
  return guarded("aggiunta al piano", async () => {
    const db = getDb();
    const d = await getProductionPageData(db);
    const { productId, fragranceId, qty } = parsed.value;
    const check = calculate(productId, fragranceId, qty, d);
    if (!check.ok) return check;
    // un prodotto senza riga fragranza non tiene la fragranza scelta
    await addToPlan(db, productId, check.value.fragrance ? fragranceId : null, qty, me.id);
    refresh();
    return { ok: true };
  });
}

export async function setPlanQtyAction(id: number, qty: string): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  const q = qty.trim();
  if (!/^\d{1,4}$/.test(q) || Number(q) < 1 || Number(q) > MAX_PIECES) {
    return { ok: false, error: `Pezzi: un numero intero da 1 a ${MAX_PIECES}.` };
  }
  return guarded("modifica del piano", async () => {
    if (!(await setPlanQty(getDb(), id, Number(q), me.id))) {
      return { ok: false, error: "Riga non trovata: ricarica la pagina." };
    }
    refresh();
    return { ok: true };
  });
}

export async function removePlanRowAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  return guarded("riga del piano", async () => {
    await removePlanRow(getDb(), id);
    refresh();
    return { ok: true };
  });
}

export async function clearPlanAction(): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  return guarded("svuotamento del piano", async () => {
    await clearPlan(getDb());
    refresh();
    return { ok: true };
  });
}

export interface FormulaForm {
  name: string;
  description: string;
  kind: string;
  /** Solo per le formule nuove: il prezzo poi si cambia in Margini */
  price: string;
  lines: { itemId?: number; qty: string }[];
}

export async function saveFormulaAction(
  id: number | null,
  data: FormulaForm,
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Formula non valida." };
  const formula = parseFormulaInput(data);
  if (!formula.ok) return formula;
  if (id === null) {
    const head = parseCostProductHead(data);
    if (!head.ok) return head;
    return guarded("creazione formula", async () => {
      await createCostProduct(
        getDb(),
        { ...head.value, kind: formula.value.kind, lines: formula.value.lines },
        me.id,
      );
      refresh();
      return { ok: true };
    });
  }
  return guarded("modifica formula", async () => {
    await updateFormula(getDb(), id, formula.value, me.id);
    refresh();
    return { ok: true };
  });
}

export async function deleteFormulaAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Formula non valida." };
  return guarded("eliminazione formula", async () => {
    if (!(await deleteCostProduct(getDb(), id))) {
      return {
        ok: false,
        error: "La formula è usata da una produzione registrata: non si può eliminare.",
      };
    }
    refresh();
    return { ok: true };
  });
}
```

- [ ] **Step 5: Calcolatore** `produzione/calculator.tsx`

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  calculate,
  fragrancePerPiece,
  fragrancesFor,
  MAX_PIECES,
  type PlanData,
} from "@/lib/production-plan";
import { addToPlanAction } from "./actions";
import { formatAmount } from "./format";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";

/** Prodotto → fragranza adatta → pezzi: quanto serve, poi "Aggiungi al piano". */
export function Calculator({ data }: { data: PlanData }) {
  const products = data.products.filter((p) => data.recipe.some((l) => l.product_id === p.id));
  const [productId, setProductId] = useState<number | null>(products[0]?.id ?? null);
  const [fragranceId, setFragranceId] = useState("");
  const [qty, setQty] = useState("6");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const product = products.find((p) => p.id === productId) ?? null;
  const needsFragrance = product
    ? fragrancePerPiece(product.id, data.recipe, data.items) !== null
    : false;
  const choices = product && needsFragrance ? fragrancesFor(product, data.fragrances) : [];
  const n = /^\d{1,4}$/.test(qty.trim()) ? Number(qty.trim()) : 0;
  const ready =
    product !== null && n >= 1 && n <= MAX_PIECES && (!needsFragrance || fragranceId !== "");
  const result = ready
    ? calculate(product.id, needsFragrance ? Number(fragranceId) : null, n, data)
    : null;

  if (products.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna formula: creala in fondo alla pagina, in Formule.
      </p>
    );
  }

  const add = () =>
    start(async () => {
      if (!product) return;
      const r = await addToPlanAction({
        productId: product.id,
        fragranceId: needsFragrance ? fragranceId : "",
        qty,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setError(null);
      toast.success("Aggiunto al piano");
    });

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr_7rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="calc-prodotto">Prodotto</Label>
          <select
            id="calc-prodotto"
            className={SELECT_CLASS}
            value={productId ?? ""}
            onChange={(e) => {
              setProductId(Number(e.target.value));
              setFragranceId("");
              setError(null);
            }}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="calc-fragranza">Fragranza</Label>
          <select
            id="calc-fragranza"
            className={SELECT_CLASS}
            value={needsFragrance ? fragranceId : ""}
            disabled={!needsFragrance}
            onChange={(e) => {
              setFragranceId(e.target.value);
              setError(null);
            }}
          >
            <option value="">{needsFragrance ? "Scegli…" : "Non serve"}</option>
            {choices.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} · {formatAmount(f.stock_g, "g")} in casa
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="calc-pezzi">Pezzi</Label>
          <Input
            id="calc-pezzi"
            inputMode="numeric"
            value={qty}
            onChange={(e) => {
              setQty(e.target.value);
              setError(null);
            }}
            className="text-right tabular-nums"
          />
        </div>
      </div>

      <div aria-live="polite" className="min-h-16 text-sm">
        {result === null ? (
          <p className="text-muted-foreground">
            Scegli prodotto, fragranza e pezzi: qui vedi quanto serve.
          </p>
        ) : !result.ok ? (
          <p className="text-mattone">{result.error}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {result.value.fragrance ? (
              <li className="font-medium">
                {result.value.fragrance.fragrance.name}:{" "}
                {formatAmount(result.value.fragrance.need, "g")}
                {result.value.fragrance.missing > 0 ? (
                  <span className="text-mattone">
                    {" "}
                    · ne hai {formatAmount(result.value.fragrance.stock, "g")}, mancano{" "}
                    {formatAmount(result.value.fragrance.missing, "g")}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {" "}
                    · ne hai {formatAmount(result.value.fragrance.stock, "g")} ✓
                  </span>
                )}
              </li>
            ) : null}
            {result.value.items.map((i) => (
              <li key={i.item.id}>
                {i.item.name}: {formatAmount(i.need, i.item.unit)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p aria-live="polite" className={error ? ERROR_CLASS : "sr-only"}>
        {error ?? ""}
      </p>
      <Button
        className="self-start max-sm:h-11 max-sm:w-full"
        disabled={pending || result === null || !result.ok}
        onClick={add}
      >
        Aggiungi al piano
      </Button>
    </div>
  );
}
```

- [ ] **Step 6: Riepilogo condiviso** `produzione/plan-summary-view.tsx` (server-friendly, usato anche in stampa)

```tsx
import { ExternalLink } from "lucide-react";
import type { PlanSummary } from "@/lib/production-plan";
import { cn } from "@/lib/utils";
import { formatAmount } from "./format";

/** Fragranze (serve, hai, manca) e altre voci (totale e confezioni). print: link per intero. */
export function PlanSummaryView({
  summary,
  print = false,
}: {
  summary: PlanSummary;
  print?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      {summary.errors.length > 0 ? (
        <ul className="rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
          {summary.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {summary.fragrances.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Fragranze</h3>
          <ul className="rounded-lg border border-linea bg-card">
            {summary.fragrances.map((f) => (
              <li
                key={f.fragrance.id}
                className="flex flex-col gap-0.5 border-t border-linea px-4 py-2 first:border-t-0 sm:flex-row sm:justify-between sm:gap-3"
              >
                <span>
                  <span className="font-medium">{f.fragrance.name}</span>
                  {f.fragrance.supplier ? (
                    <span className="text-muted-foreground"> · {f.fragrance.supplier}</span>
                  ) : null}
                  {f.fragrance.url ? (
                    print ? (
                      <span className="block text-xs break-all text-muted-foreground">
                        {f.fragrance.url}
                      </span>
                    ) : (
                      <a
                        href={f.fragrance.url}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-1 inline-flex items-center gap-0.5 text-xs underline underline-offset-2"
                      >
                        link
                        <ExternalLink aria-hidden className="size-3" />
                      </a>
                    )
                  ) : null}
                </span>
                <span className="tabular-nums">
                  serve {formatAmount(f.need, "g")} · hai {formatAmount(f.stock, "g")} ·{" "}
                  <span
                    className={cn(
                      "font-semibold",
                      f.missing > 0 ? "text-mattone" : "text-muted-foreground",
                    )}
                  >
                    {f.missing > 0 ? `manca ${formatAmount(f.missing, "g")}` : "basta"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {summary.items.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Cera, alcool e packaging</h3>
          <ul className="rounded-lg border border-linea bg-card">
            {summary.items.map((i) => (
              <li
                key={i.item.id}
                className="flex justify-between gap-3 border-t border-linea px-4 py-2 first:border-t-0"
              >
                <span>{i.item.name}</span>
                <span className="tabular-nums">
                  {formatAmount(i.need, i.item.unit)}
                  <span className="text-muted-foreground">
                    {" "}
                    · {i.packs} × {formatAmount(i.item.pack_qty, i.item.unit)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 7: Righe del piano** `produzione/plan-view.tsx`

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PlanData, PlanRow } from "@/lib/production-plan";
import { clearPlanAction, removePlanRowAction, setPlanQtyAction } from "./actions";

/** Righe del piano con pezzi modificabili (si salvano uscendo dal campo), Togli e Svuota. */
export function PlanView({ rows, data }: { rows: PlanRow[]; data: PlanData }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, start] = useTransition();
  const productName = (id: number) =>
    data.products.find((p) => p.id === id)?.name ?? "Prodotto eliminato";
  const fragranceName = (id: number | null) =>
    id === null ? null : (data.fragrances.find((f) => f.id === id)?.name ?? null);

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Il piano è vuoto: usa il calcolatore qui sopra e premi Aggiungi al piano.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-lg border border-linea bg-card">
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex items-center gap-3 border-t border-linea px-4 py-2 first:border-t-0"
          >
            <span className="min-w-0 flex-1">
              {productName(r.product_id)}
              {fragranceName(r.fragrance_id) ? (
                <span className="text-muted-foreground"> · {fragranceName(r.fragrance_id)}</span>
              ) : null}
            </span>
            <QtyInput row={r} />
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-10"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await removePlanRowAction(r.id);
                  if (!res.ok) toast.error(res.error);
                })
              }
            >
              Togli
            </Button>
          </li>
        ))}
      </ul>
      {confirmClear ? (
        <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await clearPlanAction();
                if (!res.ok) toast.error(res.error);
                setConfirmClear(false);
              })
            }
          >
            Sì, svuota il piano
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => setConfirmClear(false)}>
            Annulla
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11"
          onClick={() => setConfirmClear(true)}
        >
          Svuota piano
        </Button>
      )}
    </div>
  );
}

function QtyInput({ row }: { row: PlanRow }) {
  const shown = String(row.qty);
  const [value, setValue] = useState(shown);
  const [synced, setSynced] = useState(shown);
  const [pending, start] = useTransition();
  if (synced !== shown) {
    setSynced(shown);
    setValue(shown);
  }
  const save = () => {
    if (value.trim() === shown) return;
    start(async () => {
      const r = await setPlanQtyAction(row.id, value);
      if (!r.ok) {
        toast.error(r.error);
        setValue(shown);
      }
    });
  };
  return (
    <Input
      aria-label="Pezzi"
      inputMode="numeric"
      value={value}
      disabled={pending}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="w-20 text-right tabular-nums"
    />
  );
}
```

- [ ] **Step 8: Consigli** `produzione/hints.tsx`

```tsx
import Link from "next/link";
import type { CanMakeRow } from "@/lib/production-plan";
import { formatAmount } from "./format";

/** Consigli A (cosa puoi fare con quello che hai) e B (fondi da finire). */
export function Hints({ canMake, leftovers }: { canMake: CanMakeRow[]; leftovers: CanMakeRow[] }) {
  if (canMake.length === 0 && leftovers.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna fragranza in giacenza: scrivi i grammi che hai in{" "}
        <Link href="/fragranze" className="underline underline-offset-2">
          Fragranze
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-2 rounded-lg border border-linea bg-card px-4 py-3">
        <h3 className="text-sm font-semibold">Cosa puoi fare con quello che hai</h3>
        <ul className="flex flex-col gap-1 text-sm">
          {canMake.map((r) => (
            <li key={`${r.fragrance.id}-${r.product.id}`} className="flex justify-between gap-3">
              <span>
                {r.fragrance.name}{" "}
                <span className="text-muted-foreground">
                  ({formatAmount(r.fragrance.stock_g, "g")})
                </span>
              </span>
              <span className="tabular-nums">
                {r.pieces} × {r.product.name.toLowerCase()}
              </span>
            </li>
          ))}
          {canMake.length === 0 ? (
            <li className="text-muted-foreground">Nessuna fragranza basta per un pezzo intero.</li>
          ) : null}
        </ul>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-linea bg-card px-4 py-3">
        <h3 className="text-sm font-semibold">Fondi da finire</h3>
        <ul className="flex flex-col gap-1 text-sm">
          {leftovers.map((r) => (
            <li key={r.fragrance.id} className="flex justify-between gap-3">
              <span>
                {r.fragrance.name}{" "}
                <span className="text-muted-foreground">
                  ({formatAmount(r.fragrance.stock_g, "g")})
                </span>
              </span>
              <span className={r.pieces === 0 ? "text-mattone" : "tabular-nums"}>
                {r.pieces === 0
                  ? "non basta per un pezzo"
                  : `${r.pieces} × ${r.product.name.toLowerCase()}`}
              </span>
            </li>
          ))}
          {leftovers.length === 0 ? (
            <li className="text-muted-foreground">Nessun fondo da finire.</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
```

- [ ] **Step 9: Formule** – modifica `produzione/formulas.tsx`

1. Togli `categoryCost`, `CATEGORY_LABELS`, `MATERIAL_CATEGORIES`, `FRAGRANCE_LABEL`, `fragranceUnit` e la riga generica: `type FormLine = { itemId: number; qty: string }`, `lineKey = (itemId: number) => \`i:${itemId}\``.
2. Nella vista della scheda: nome della riga = `item?.name ?? "Voce eliminata"`, unità = `item?.unit ?? "pz"`; se `item && isFragranceItem(item)` aggiungi dopo il nome `<span className="text-muted-foreground"> (scelta nel calcolatore)</span>`. Sotto il nome del prodotto mostra il tipo: `{KIND_LABELS[p.kind]}`.
3. Nel `FormulaForm`: aggiungi una `select name="kind"` con `PRODUCT_KINDS`/`KIND_LABELS` (valore iniziale `p?.kind ?? "candela"`), passa `kind` in `saveFormulaAction`; nell'elenco delle voci da aggiungere togli l'opzione della fragranza generica (la voce Fragranza è già fra le voci) e qualsiasi codice che crea righe `{ category: "fragranza" }`.
4. Esegui `grep -n "category" "src/app/(cassa)/produzione/formulas.tsx"`: alla fine non deve restare nulla.

- [ ] **Step 10: Pagina** `produzione/page.tsx` (riscrivi)

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { getDb } from "@/lib/db/server";
import { leftovers, planSummary, whatYouCanMake } from "@/lib/production-plan";
import { getProductionPageData } from "@/lib/production-repo";
import { Calculator } from "./calculator";
import { Formulas } from "./formulas";
import { Hints } from "./hints";
import { PlanSummaryView } from "./plan-summary-view";
import { PlanView } from "./plan-view";

export const metadata: Metadata = { title: "Produzione" };

/**
 * Produzione (Step 43): calcolatore, piano condiviso con riepilogo, consigli e formule.
 * Giacenze solo delle fragranze (pagina Fragranze); nessuna scrittura su WooCommerce.
 */
export default async function ProduzionePage() {
  await connection();
  const data = await getProductionPageData(getDb());
  const summary = planSummary(data.plan, data);
  const formulas = data.products.filter((p) => data.recipe.some((l) => l.product_id === p.id));

  return (
    <Page>
      <PageHeader
        title="Produzione"
        description="Scegli cosa fare e quanti pezzi: vedi quanto serve, lo aggiungi al piano e sotto trovi cosa ordinare. Quantità arrotondate per eccesso."
      />
      <Section id="calcolatore" title="Calcolatore">
        <Calculator data={data} />
      </Section>
      <Section
        id="piano"
        title="Piano e da ordinare"
        description="Il piano è condiviso e resta salvato finché non lo svuoti."
        actions={
          data.plan.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-10"
              nativeButton={false}
              render={<Link href="/produzione/lista" />}
            >
              Scarica PDF
            </Button>
          ) : null
        }
      >
        <PlanView rows={data.plan} data={data} />
        {data.plan.length > 0 ? <PlanSummaryView summary={summary} /> : null}
      </Section>
      <Section
        id="consigli"
        title="Consigli"
        description="Dalle giacenze in Fragranze; contano solo i grammi di fragranza."
      >
        <Hints canMake={whatYouCanMake(data)} leftovers={leftovers(data)} />
      </Section>
      <details id="formule" className="rounded-lg border border-linea bg-card">
        <summary className="cursor-pointer px-4 py-3 font-semibold">
          Formule ({formulas.length})
        </summary>
        <div className="border-t border-linea p-4">
          <Formulas products={data.products} recipe={data.recipe} items={data.items} />
        </div>
      </details>
    </Page>
  );
}
```

`Calculator` e `PlanView` ricevono `data` (contiene `items`, `recipe`, `products`, `fragrances`, `plan`, `settings`): sono dati che oggi la pagina già passa ai componenti client, nessuna chiave segreta.

- [ ] **Step 11: Pagina stampabile** `produzione/lista/page.tsx` (riscrivi)

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { planSummary } from "@/lib/production-plan";
import { getProductionPageData } from "@/lib/production-repo";
import { formatDate } from "@/lib/time";
import { PlanSummaryView } from "../plan-summary-view";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Da ordinare" };

/** Piano salvato e cose da ordinare, da stampare o salvare in PDF. */
export default async function ListaPage() {
  await connection();
  const data = await getProductionPageData(getDb());
  const summary = planSummary(data.plan, data);
  const productName = (id: number) =>
    data.products.find((p) => p.id === id)?.name ?? "Prodotto eliminato";
  const fragranceName = (id: number | null) =>
    id === null ? null : (data.fragrances.find((f) => f.id === id)?.name ?? null);

  return (
    <Page className="mx-auto max-w-3xl print:max-w-none">
      <PageHeader
        title="Da ordinare"
        description={`Cerapersa · ${formatDate(new Date())}`}
        actions={<PrintButton />}
      />
      <section className="flex flex-col gap-1 text-sm">
        <h2 className="font-semibold">Da produrre</h2>
        {data.plan.length > 0 ? (
          <ul className="list-inside list-disc">
            {data.plan.map((r) => (
              <li key={r.id}>
                {r.qty} × {productName(r.product_id)}
                {fragranceName(r.fragrance_id) ? ` · ${fragranceName(r.fragrance_id)}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Il piano è vuoto: torna alla pagina Produzione.</p>
        )}
      </section>
      <PlanSummaryView summary={summary} print />
      <Link href="/produzione#piano" className="text-sm underline underline-offset-2 print:hidden">
        Torna al piano
      </Link>
    </Page>
  );
}
```

- [ ] **Step 12: Tutti i controlli**

Run: `npm run lint && npm run typecheck && npm test`
Expected: tutto verde. Correggi qui gli errori rimasti (import vecchi di `materials`, `category`, `GENERIC_CATEGORIES`). `grep -rn "materials\b\|materials-repo\|categoryCost\|GENERIC_CATEGORIES\|decodePlan\|encodePlan" src` → nessun risultato.

- [ ] **Step 13: Commit**

```bash
npm run lint >/dev/null && npm run typecheck >/dev/null && npm test >/dev/null && git add -A "src/app/(cassa)/produzione" src/lib && git commit -m "Step 43: Produzione rifatta (calcolatore, piano, consigli, formule)"
```

---

### Task 9: Script di importazione dei costi

**Files:**

- Modify: `scripts/import-costs.mjs`

- [ ] **Step 1:** Nel blocco delle righe di formula (righe ~171-178), sostituisci il ramo `l.item === GENERIC_FRAGRANCE` (che inserisce una riga di categoria) con l'inserimento sulla voce:

```js
      ...p.lines.map(
        (l) =>
          `INSERT INTO cost_recipe_lines (product_id, item_id, qty) ` +
          `SELECT p.id, i.id, ${sql(l.qty)} FROM cost_products p, cost_items i ` +
          `WHERE p.code = ${sql(p.code)} AND i.code = ${sql(l.item)};`,
      ),
```

Togli la costante `GENERIC_FRAGRANCE` e aggiorna il commento. Aggiungi `kind` all'INSERT dei prodotti: `${sql(p.code === "candela" ? "candela" : p.code === "spray" ? "spray" : "altro")}` nella colonna `kind`. La voce `fragranza` del JSON continua a entrare con `ON CONFLICT (code) DO NOTHING`: se la voce esiste già (dopo la 0026 sì) non cambia nulla.

- [ ] **Step 2:** Verifica la sintassi: `node --check scripts/import-costs.mjs`. **Non** eseguire lo script (scrive su D1).

- [ ] **Step 3: Commit**

```bash
git add scripts/import-costs.mjs && git commit -m "Step 43: importazione costi con la riga fragranza su voce"
```

---

### Task 10: Verifica finale, TODO e consegna ad Andrea

- [ ] **Step 1: Controlli completi**

Run: `npm run lint && npm run typecheck && npm test && npm run format:check && npm run build && npm run cf:size`
Expected: tutto verde; annota il valore di `cf:size`.

- [ ] **Step 2: Prova a mano in locale** (anteprima su 8799, non un secondo `next dev`)

```bash
node scripts/password-hash.mjs <password-temporanea>   # poi INSERT dell'utente 'verifica' nel D1 locale
npx opennextjs-cloudflare preview --port 8799
```

Controlla a 390 e 1440 px, con screenshot:

- **Fragranze**: 45 voci; ricerca "lav"; filtro Spray; giacenza "12,5" salvata e "0" salvato; nuova fragranza con nome già usato → errore.
- **Produzione**: candela → solo fragranze candele/entrambi; 6 pezzi → fabbisogno; "Aggiungi al piano" due volte → pezzi sommati; palo santo senza fragranza due volte → una riga; riepilogo con "manca"; elimina una fragranza usata nel piano → avviso nel riepilogo; Consigli A e B; Svuota piano; pagina stampabile in anteprima di stampa.
- **Margini**: voce Fragranza a 12,68 cent/g senza "Elimina"; candela con costo uguale a prima della migrazione (Fragranza 12,68 cent/g), modifica del prezzo della cera che cambia il costo.
  Poi chiudi l'anteprima e `DELETE FROM users WHERE username='verifica'` sul D1 locale.

- [ ] **Step 3: TODO** – in `TODO.md`, Step 43, spunta "Spec rivista da Andrea", "Piano di implementazione" e "Ramo separato: …"; lascia aperte "Prova di Andrea sul server locale" e "Solo dopo l'ok di Andrea…".

- [ ] **Step 4: Commit sul ramo** (nessun push su `main`)

```bash
npm run format:check >/dev/null && npm test >/dev/null && git add TODO.md && git commit -m "Step 43: verifiche e TODO (worker <valore cf:size> MiB)"
```

Il push del ramo (`git push -u origin step-43-produzione-fragranze`) solo se Andrea vuole vedere la CI; il deploy automatico parte solo da `main`.

- [ ] **Step 5: Consegna** – scrivi ad Andrea cosa provare sul server locale (`/fragranze`, `/produzione`, `/margini`) con gli screenshot, e ricorda i passi dopo l'ok:
  1. Controllo dei nomi doppi online, in sola lettura: `npx wrangler d1 execute DB --remote --command "SELECT name, COUNT(*) c FROM cost_items WHERE category='fragranza' GROUP BY name COLLATE NOCASE HAVING c > 1"` (deve essere vuoto).
  2. Merge su `main`.
  3. `npm run db:migrate:remote`.
  4. Push (deploy automatico).
  5. Lo step passa in STORICO.md.
