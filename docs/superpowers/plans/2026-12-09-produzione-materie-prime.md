# Formule e ordini materie prime (Step 42) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nuova pagina `/produzione` (sotto Statistiche) con materie prime e giacenze, formule, pezzi realizzabili, registrazione della produzione e lista della spesa stampabile; la pagina Costi diventa **Margini** e ricava i costi da queste materie prime.

**Architecture:** `cost_items` diventa l'anagrafica delle materie prime (+ `category`, `stock_qty`); `cost_recipe_lines` viene ricostruita perché una riga punti a una voce o a una categoria (fragranza); due tabelle nuove `productions` e `material_movements`. Calcoli puri in `src/lib/materials.ts`, scritture D1 in `src/lib/materials-repo.ts` (sempre in `db.batch`), pagina e azioni server in `src/app/(cassa)/produzione/`. Margini (`/margini`, ex `/costi`) legge le stesse tabelle e per le righe di categoria usa la media €/unità.

**Tech Stack:** Next.js 16 (App Router, server actions, `refresh()` da `next/cache`), Cloudflare D1 (SQLite), zod 4, Vitest con `node:sqlite` (`createTestDb`), Tailwind, componenti `@/components/ui/*`, `sonner` per i toast.

**Spec:** [docs/superpowers/specs/2026-12-09-produzione-materie-prime-design.md](../specs/2026-12-09-produzione-materie-prime-design.md)

## Global Constraints

- **Un solo commit per lo step** (`Step 42: …`) con push alla fine (Task 9): i task NON fanno commit propri (regola del progetto in TODO.md, prevale sul "commit frequenti" della skill).
- Prima del commit passano `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; `npm run cf:size` riportato nel messaggio di commit (limite 3 MiB compressi).
- Nessuna nuova dipendenza. Nessuna scrittura su WooCommerce (niente `withStockLock`).
- Importi in centesimi interi; messaggi dell'interfaccia in italiano.
- Niente dati economici veri nel repository: nei test e nei segnaposto solo valori di esempio.
- Pagine con `Page`, `PageHeader`, `Section` (`src/components/layout/page.tsx`); input a 16 px (`text-[16px] md:text-base`), pulsanti `outline` sui riquadri colorati, pulsanti sotto il testo sul telefono, nessuno spostamento di layout ai clic.
- Ogni scrittura registra l'operatore (`currentUser()`); errori imprevisti nelle azioni → `systemLog()` (`src/lib/system-log.ts`, sorgente `"server"`).
- **Arrotondamento**: quantità ricavate dalle formule → per eccesso all'unità intera, sul totale della voce (`ceilUnit`); pezzi realizzabili → per difetto.
- **Costi → Margini**: menu, titolo, rotta `/margini`; `/costi` rimanda a `/margini` (redirect in `next.config.ts`).
- Prima di scrivere codice Next leggere `node_modules/next/dist/docs/` per redirect, `PageProps`, `searchParams` (AGENTS.md: questa versione di Next ha cambiamenti incompatibili).
- In locale: mai cancellare gli utenti locali; per gli screenshot usare un utente temporaneo (memoria del progetto).

## Review Focus

1. **Numeri con la virgola e decimali in virgola mobile** ("2,5" confezioni; 0,1 × 3) → giacenze salvate arrotondate a 3 decimali, fabbisogni arrotondati per eccesso all'intero; nessun 25,000000004 a schermo. Test in Task 3 (`ceilUnit`, `maxPieces`) e Task 4 (arrivo da 2,5 confezioni).
2. **Formula con fragranza ma nessuna fragranza in archivio** → la tabella "Quanto posso produrre" mostra un messaggio, la produzione chiede di sceglierla; niente errore 500. Test in Task 3 (`producibleTable` senza fragranze).
3. **Fragranze con unità diverse** (una in g e una in ml) → errore leggibile, nessun numero sbagliato, in Margini costo "non calcolato". Test in Task 2 e Task 3.
4. **Doppio clic su "Annulla produzione"** → le giacenze tornano una volta sola. Test in Task 4 (`cancelProduction` chiamato due volte).
5. **Indirizzo del piano modificato a mano o con formula eliminata** (`?piano=abc,99::5`) → righe non valide ignorate con avviso, la pagina si apre. Test in Task 3 (`decodePlan`, `shoppingList` con formula inesistente).

---

## File Structure

| File                                               | Responsabilità                                                                                                        |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `migrations/0025_materials.sql` (nuovo)            | categoria e giacenza su `cost_items`, ricostruzione `cost_recipe_lines`, tabelle `productions` e `material_movements` |
| `src/lib/db/migration-0025.test.ts` (nuovo)        | prova della migrazione su dati esistenti                                                                              |
| `src/lib/material-categories.ts` (nuovo)           | elenco categorie, etichette, unità predefinite                                                                        |
| `src/lib/costs.ts` (modifica)                      | tipi con categoria/giacenza, righe di categoria, media di categoria, validazione voce/testata/formula                 |
| `src/lib/costs-repo.ts` (modifica)                 | lettura con categoria, inserimento righe di categoria, testata prodotto, eliminazioni bloccate                        |
| `src/lib/materials.ts` (nuovo)                     | calcoli puri: fabbisogni, pezzi realizzabili, mancanze, piano, lista della spesa, validazione movimenti               |
| `src/lib/materials-repo.ts` (nuovo)                | dati della pagina, arrivo, conteggio, produzione, annullamento, formule                                               |
| `src/components/ui/field-classes.ts` (nuovo)       | `SELECT_CLASS`, `TEXTAREA_CLASS` condivise (spostate da `costi/product-card.tsx`)                                     |
| `src/app/(cassa)/produzione/*` (nuovi)             | pagina, azioni, componenti                                                                                            |
| `src/app/(cassa)/produzione/lista/*` (nuovi)       | lista della spesa stampabile                                                                                          |
| `src/app/(cassa)/margini/*` (spostati da `costi/`) | pagina Margini in sola lettura per voci e ricette                                                                     |
| `src/components/layout/main-nav.tsx` (modifica)    | voci Margini e Produzione                                                                                             |
| `next.config.ts` (modifica)                        | redirect `/costi` → `/margini`                                                                                        |
| `scripts/import-costs.mjs` (modifica)              | categoria dalle chiavi del JSON                                                                                       |
| `TODO.md`, `STORICO.md`                            | spunte e chiusura dello step                                                                                          |

---

### Task 1: Migrazione 0025 e tipi di base

**Files:**

- Create: `migrations/0025_materials.sql`
- Create: `src/lib/material-categories.ts`
- Create: `src/lib/db/migration-0025.test.ts`
- Modify: `src/lib/costs.ts` (interfacce `CostItem`, `RecipeLine`; export di `Parsed`)
- Modify: `src/lib/costs-repo.ts` (`getCostData`)
- Modify: `src/lib/costs.test.ts`, `src/lib/costs-repo.test.ts` (fixture)

**Interfaces:**

- Produces:
  - `MATERIAL_CATEGORIES`, `type MaterialCategory`, `CATEGORY_LABELS: Record<MaterialCategory,string>`, `CATEGORY_DEFAULT_UNIT: Record<MaterialCategory, CostUnit>`, `GENERIC_CATEGORIES: readonly ["fragranza"]`, `isMaterialCategory(v): v is MaterialCategory`
  - `CostItem` con in più `category: MaterialCategory; stock_qty: number`
  - `RecipeLine = { product_id: number; item_id: number | null; category: MaterialCategory | null; qty: number }`
  - `export type Parsed<T>` da `costs.ts`

- [ ] **Step 1: Scrivi il test della migrazione**

`src/lib/db/migration-0025.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { createTestDb } from "./sqlite-test";

// Migrazione 0025: materie prime con categoria e giacenza, righe di formula su voce o categoria.
describe("migrazione 0025 (materie prime e formule)", () => {
  it("assegna le categorie dai codici e trasforma la fragranza in riga di categoria", () => {
    const db = createTestDb({ before: "0025" });
    const item = db.raw.prepare(
      `INSERT INTO cost_items (code, name, unit, pack_qty, pack_price_cents, updated_at)
       VALUES (?, ?, ?, 1000, 1000, '2026-01-01')`,
    );
    item.run("cera_soia_sp50", "Cera", "g");
    item.run("fragranza", "Fragranza (media)", "g");
    item.run("bicchiere_30cl", "Bicchiere", "pz");
    item.run(null, "Voce mia", "pz");
    db.raw.exec(
      `INSERT INTO cost_products (code, name, sale_price_cents, updated_at)
         VALUES ('candela', 'Candela', 2000, '2026-01-01');
       INSERT INTO cost_recipe_lines (product_id, item_id, qty) VALUES (1, 1, 180), (1, 2, 18), (1, 3, 1);`,
    );

    db.migrateRest();

    expect(
      db.raw.prepare("SELECT name, category, stock_qty FROM cost_items ORDER BY id").all(),
    ).toEqual([
      { name: "Cera", category: "cera", stock_qty: 0 },
      { name: "Fragranza (media)", category: "fragranza", stock_qty: 0 },
      { name: "Bicchiere", category: "bicchiere", stock_qty: 0 },
      { name: "Voce mia", category: "altro", stock_qty: 0 },
    ]);
    expect(
      db.raw
        .prepare("SELECT product_id, item_id, category, qty FROM cost_recipe_lines ORDER BY id")
        .all(),
    ).toEqual([
      { product_id: 1, item_id: 1, category: null, qty: 180 },
      { product_id: 1, item_id: null, category: "fragranza", qty: 18 },
      { product_id: 1, item_id: 3, category: null, qty: 1 },
    ]);
  });

  it("una riga ha la voce oppure la categoria, mai tutte e due", () => {
    const db = createTestDb();
    db.raw.exec(
      `INSERT INTO cost_items (name, unit, pack_qty, pack_price_cents, updated_at)
         VALUES ('Cera', 'g', 1, 1, 'x');
       INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('C', 100, 'x');`,
    );
    const ins = db.raw.prepare(
      "INSERT INTO cost_recipe_lines (product_id, item_id, category, qty) VALUES (1, ?, ?, 1)",
    );
    expect(() => ins.run(1, "fragranza")).toThrow();
    expect(() => ins.run(null, null)).toThrow();
    ins.run(null, "fragranza");
    expect(() => ins.run(null, "fragranza")).toThrow(); // stessa categoria due volte
  });

  it("categoria fuori elenco rifiutata", () => {
    const db = createTestDb();
    expect(() =>
      db.raw.exec(
        `INSERT INTO cost_items (name, unit, pack_qty, pack_price_cents, updated_at, category)
         VALUES ('X', 'g', 1, 1, 'x', 'boh')`,
      ),
    ).toThrow();
  });
});
```

- [ ] **Step 2: Esegui il test e verifica che fallisca**

Run: `npx vitest run src/lib/db/migration-0025.test.ts`
Expected: FAIL con "Migrazione 0025 non trovata".

- [ ] **Step 3: Scrivi la migrazione**

`migrations/0025_materials.sql`:

```sql
-- Step 42: materie prime con giacenza, formule con righe generiche, produzioni e movimenti.
-- cost_items diventa l'anagrafica delle materie prime della pagina Produzione.
ALTER TABLE cost_items ADD COLUMN category TEXT NOT NULL DEFAULT 'altro' CHECK (category IN (
  'fragranza', 'cera', 'bicchiere', 'stoppino', 'adesivo_stoppino', 'tubo', 'flyer',
  'contenitore_spray', 'acqua', 'alcool', 'palo_santo', 'altro'));
-- giacenza nell'unità della voce (g, ml, pz, stick); può andare sotto zero dopo una produzione forzata
ALTER TABLE cost_items ADD COLUMN stock_qty REAL NOT NULL DEFAULT 0;

-- Categorie delle voci caricate da costi-produzione.json (stessa tabella in scripts/import-costs.mjs)
UPDATE cost_items SET category = CASE code
  WHEN 'cera_soia_sp50' THEN 'cera'
  WHEN 'fragranza' THEN 'fragranza'
  WHEN 'alcool_96' THEN 'alcool'
  WHEN 'acqua_demineralizzata' THEN 'acqua'
  WHEN 'bicchiere_30cl' THEN 'bicchiere'
  WHEN 'stoppino_e_adesivo' THEN 'stoppino'
  WHEN 'tubo_cartone_candela' THEN 'tubo'
  WHEN 'bottiglia_spray_250ml' THEN 'contenitore_spray'
  WHEN 'palo_santo_stick' THEN 'palo_santo'
  ELSE 'altro' END
WHERE code IS NOT NULL;

-- SQLite non cambia vincoli: la tabella delle ricette si ricostruisce.
-- Una riga punta a una voce precisa oppure a una categoria (es. "fragranza: 18 g").
CREATE TABLE cost_recipe_lines_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES cost_products (id) ON DELETE CASCADE,
  item_id INTEGER REFERENCES cost_items (id),
  category TEXT CHECK (category IS NULL OR category IN (
    'fragranza', 'cera', 'bicchiere', 'stoppino', 'adesivo_stoppino', 'tubo', 'flyer',
    'contenitore_spray', 'acqua', 'alcool', 'palo_santo', 'altro')),
  qty REAL NOT NULL CHECK (qty > 0),
  CHECK ((item_id IS NULL) <> (category IS NULL)),
  UNIQUE (product_id, item_id),
  UNIQUE (product_id, category)
);

-- La vecchia voce "fragranza" (media dei fornitori) diventa la riga generica della categoria
INSERT INTO cost_recipe_lines_new (product_id, item_id, category, qty)
SELECT l.product_id,
       CASE WHEN i.code = 'fragranza' THEN NULL ELSE l.item_id END,
       CASE WHEN i.code = 'fragranza' THEN 'fragranza' ELSE NULL END,
       l.qty
FROM cost_recipe_lines l JOIN cost_items i ON i.id = l.item_id
ORDER BY l.product_id, l.item_id;

DROP TABLE cost_recipe_lines;
ALTER TABLE cost_recipe_lines_new RENAME TO cost_recipe_lines;

-- Produzioni registrate (annullabili)
CREATE TABLE productions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES cost_products (id),
  fragrance_item_id INTEGER REFERENCES cost_items (id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  created_at TEXT NOT NULL,
  created_by INTEGER,
  cancelled_at TEXT,
  cancelled_by INTEGER
);
CREATE INDEX productions_created ON productions (created_at);

-- Ogni variazione di giacenza, con segno, nell'unità della voce
CREATE TABLE material_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES cost_items (id) ON DELETE CASCADE,
  delta REAL NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('arrivo', 'correzione', 'uso_altro', 'produzione', 'annullo_produzione')),
  production_id INTEGER REFERENCES productions (id),
  note TEXT,
  created_at TEXT NOT NULL,
  created_by INTEGER
);
CREATE INDEX material_movements_created ON material_movements (created_at);
CREATE INDEX material_movements_item ON material_movements (item_id);
CREATE INDEX material_movements_production ON material_movements (production_id);
```

- [ ] **Step 4: Crea le categorie**

`src/lib/material-categories.ts`:

```ts
import type { CostUnit } from "./costs";

/** Categorie delle materie prime (Step 42). Stesso elenco del CHECK in migrations/0025. */
export const MATERIAL_CATEGORIES = [
  "fragranza",
  "cera",
  "bicchiere",
  "stoppino",
  "adesivo_stoppino",
  "tubo",
  "flyer",
  "contenitore_spray",
  "acqua",
  "alcool",
  "palo_santo",
  "altro",
] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  fragranza: "Fragranze",
  cera: "Cera",
  bicchiere: "Bicchieri candele",
  stoppino: "Stoppini",
  adesivo_stoppino: "Adesivi stoppini",
  tubo: "Tubi in carta",
  flyer: "Flyer informativi",
  contenitore_spray: "Contenitori spray",
  acqua: "Acqua distillata",
  alcool: "Alcool",
  palo_santo: "Palo santo",
  altro: "Altro",
};

/** Unità proposta per una voce nuova della categoria (e mostrata se la categoria è vuota). */
export const CATEGORY_DEFAULT_UNIT: Record<MaterialCategory, CostUnit> = {
  fragranza: "g",
  cera: "g",
  bicchiere: "pz",
  stoppino: "pz",
  adesivo_stoppino: "pz",
  tubo: "pz",
  flyer: "pz",
  contenitore_spray: "pz",
  acqua: "ml",
  alcool: "ml",
  palo_santo: "stick",
  altro: "pz",
};

/** Categorie usabili come riga generica di una formula (per ora solo la fragranza). */
export const GENERIC_CATEGORIES = ["fragranza"] as const satisfies readonly MaterialCategory[];

export const isMaterialCategory = (v: unknown): v is MaterialCategory =>
  typeof v === "string" && (MATERIAL_CATEGORIES as readonly string[]).includes(v);
```

- [ ] **Step 5: Aggiorna i tipi in `costs.ts`**

In `src/lib/costs.ts` aggiungi in cima `import type { MaterialCategory } from "./material-categories";` e cambia:

```ts
export interface CostItem {
  id: number;
  code: string | null;
  name: string;
  unit: CostUnit;
  pack_qty: number;
  pack_price_cents: number;
  supplier: string | null;
  url: string | null;
  note: string | null;
  /** Categoria della materia prima (Step 42) */
  category: MaterialCategory;
  /** Giacenza nell'unità della voce; può essere negativa dopo una produzione forzata */
  stock_qty: number;
  updated_at: string;
  updated_by: number | null;
  updated_by_name?: string | null;
}

/** Riga di formula: una voce precisa oppure una categoria (es. la fragranza scelta in produzione). */
export interface RecipeLine {
  product_id: number;
  item_id: number | null;
  category: MaterialCategory | null;
  qty: number;
}
```

e rendi esportato il tipo dei risultati: `export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };` (oggi è `type Parsed<T>` non esportato).

- [ ] **Step 6: Leggi la categoria in `getCostData`**

In `src/lib/costs-repo.ts` la query delle ricette diventa:

```ts
    db
      .prepare("SELECT product_id, item_id, category, qty FROM cost_recipe_lines ORDER BY id")
      .all<RecipeLine>(),
```

- [ ] **Step 7: Sistema le fixture dei test esistenti**

In `src/lib/costs.test.ts` la funzione `item(...)` che costruisce un `CostItem` aggiunge `category: "altro" as const, stock_qty: 0`; le righe di ricetta dei test diventano `{ product_id: 7, item_id: 1, category: null, qty: 200 }` ecc. In `src/lib/costs-repo.test.ts` le attese su `data.recipe` aggiungono `category: null` (es. `[{ product_id: products[0].id, item_id: legno.id, category: null, qty: 3 }]`).

- [ ] **Step 8: Esegui i test**

Run: `npx vitest run src/lib/db/migration-0025.test.ts src/lib/costs.test.ts src/lib/costs-repo.test.ts`
Expected: PASS (i test di `analyzeProduct` passano ancora: le righe su voce non cambiano). Se `costs.test.ts` non compila per `parseCostProductInput`, va bene: lo si riscrive nel Task 2.

---

### Task 2: Margini con righe di categoria e nuova validazione delle formule

**Files:**

- Modify: `src/lib/costs.ts`
- Modify: `src/lib/costs-repo.ts`
- Test: `src/lib/costs.test.ts`, `src/lib/costs-repo.test.ts`

**Interfaces:**

- Consumes: Task 1 (`CostItem.category`, `RecipeLine.category`, `CATEGORY_LABELS`, `CATEGORY_DEFAULT_UNIT`, `isMaterialCategory`, `GENERIC_CATEGORIES`).
- Produces:
  - `categoryCost(items: readonly CostItem[], category: MaterialCategory): CategoryCost` con `type CategoryCost = { ok: true; unit: CostUnit; unitCostCents: number; count: number } | { ok: false; reason: "empty" | "mixed-units"; unit: CostUnit }`
  - `AnalyzedLine = { key: string; itemId: number | null; category: MaterialCategory | null; name: string; unit: CostUnit; qty: number; costCents: number; sharePct: number; warning: string | null }`
  - `type FormulaLine = { itemId: number; category: null; qty: number } | { itemId: null; category: MaterialCategory; qty: number }`
  - `interface FormulaInput { name: string; description: string | null; lines: FormulaLine[] }`
  - `interface CostProductHead { name: string; description: string | null; salePriceCents: number }`
  - `type CostProductInput = CostProductHead & { lines: FormulaLine[] }` (sostituisce la vecchia)
  - `parseCostProductHead(data: { name: unknown; description: unknown; price: unknown }): Parsed<CostProductHead>`
  - `parseFormulaInput(data: { name: unknown; description: unknown; lines: { itemId?: unknown; category?: unknown; qty: unknown }[] }): Parsed<FormulaInput>`
  - `CostItemInput` con in più `category: MaterialCategory`; `parseCostItemInput` legge `data.category`
  - repo: `addCostItem` / `updateCostItem` scrivono `category`; `createCostProduct(db, v: CostProductInput, by)`; `updateCostProductHead(db, id, v: CostProductHead, by)`; `updateFormula(db, id, v: FormulaInput, by)`; `deleteCostItem(db, id): Promise<boolean>` (bloccata anche se usata da produzioni); `deleteCostProduct(db, id): Promise<boolean>` (bloccata se ci sono produzioni). `parseCostProductInput` e `updateCostProduct` vengono **rimosse**.

- [ ] **Step 1: Scrivi i test dei calcoli**

In `src/lib/costs.test.ts` (sostituisci i test di `parseCostProductInput` con questi; aggiungi gli import di `categoryCost`, `parseCostProductHead`, `parseFormulaInput`):

```ts
describe("righe di categoria (media)", () => {
  const frag = (id: number, unit: "g" | "ml", packQty: number, price: number) => ({
    ...item(id, `Fragranza ${id}`, unit, packQty, price),
    category: "fragranza" as const,
  });

  it("media del costo per unità delle voci della categoria", () => {
    const items = [
      frag(1, "g", 100, 600),
      frag(2, "g", 500, 2000),
      item(3, "Cera", "g", 1000, 1000),
    ];
    const c = categoryCost(items, "fragranza");
    expect(c).toEqual({ ok: true, unit: "g", unitCostCents: 5, count: 2 }); // (6 + 4) / 2
  });

  it("categoria vuota o con unità diverse: costo non calcolato", () => {
    expect(categoryCost([], "fragranza")).toEqual({ ok: false, reason: "empty", unit: "g" });
    expect(categoryCost([frag(1, "g", 100, 600), frag(2, "ml", 100, 600)], "fragranza")).toEqual({
      ok: false,
      reason: "mixed-units",
      unit: "g",
    });
  });

  it("analyzeProduct usa la media per la riga fragranza", () => {
    const items = [
      frag(1, "g", 100, 600),
      frag(2, "g", 500, 2000),
      item(3, "Vasetto", "pz", 1, 100),
    ];
    const recipe = [
      { product_id: 7, item_id: null, category: "fragranza" as const, qty: 18 },
      { product_id: 7, item_id: 3, category: null, qty: 1 },
    ];
    const a = analyzeProduct(product(7, 2000), recipe, items, settings);
    expect(a.costCents).toBe(90 + 100);
    expect(a.lines.find((l) => l.category === "fragranza")).toMatchObject({
      key: "c:fragranza",
      itemId: null,
      name: "Fragranze (media di 2)",
      unit: "g",
      costCents: 90,
      warning: null,
    });
  });

  it("analyzeProduct con categoria vuota: avviso e costo zero", () => {
    const recipe = [{ product_id: 7, item_id: null, category: "fragranza" as const, qty: 18 }];
    const a = analyzeProduct(product(7, 2000), recipe, [], settings);
    expect(a.lines[0]).toMatchObject({ costCents: 0, name: "Fragranze" });
    expect(a.lines[0].warning).toMatch(/Nessuna voce/);
  });
});

describe("validazione formule e testata", () => {
  it("testata: nome, descrizione, prezzo", () => {
    expect(parseCostProductHead({ name: " Candela ", description: "", price: "24,00" })).toEqual({
      ok: true,
      value: { name: "Candela", description: null, salePriceCents: 2400 },
    });
    expect(parseCostProductHead({ name: "C", description: "", price: "0" }).ok).toBe(false);
  });

  it("formula: righe su voce o categoria, vuote ignorate, doppioni rifiutati", () => {
    const r = parseFormulaInput({
      name: "Candela",
      description: "",
      lines: [
        { itemId: "3", qty: "180" },
        { category: "fragranza", qty: "18,5" },
        { itemId: "4", qty: "" },
      ],
    });
    expect(r).toEqual({
      ok: true,
      value: {
        name: "Candela",
        description: null,
        lines: [
          { itemId: 3, category: null, qty: 180 },
          { itemId: null, category: "fragranza", qty: 18.5 },
        ],
      },
    });
    expect(
      parseFormulaInput({
        name: "C",
        description: "",
        lines: [
          { category: "fragranza", qty: "1" },
          { category: "fragranza", qty: "2" },
        ],
      }),
    ).toEqual({ ok: false, error: "La stessa voce compare due volte nella formula." });
    expect(
      parseFormulaInput({ name: "C", description: "", lines: [{ category: "cera", qty: "1" }] }),
    ).toEqual({ ok: false, error: "Riga generica non valida." });
    expect(parseFormulaInput({ name: "C", description: "", lines: [] })).toEqual({
      ok: false,
      error: "La formula deve avere almeno una riga.",
    });
  });

  it("voce: la categoria è obbligatoria e dall'elenco", () => {
    const base = {
      name: "Lavanda",
      unit: "g",
      packQty: "100",
      packPrice: "6,00",
      supplier: "",
      url: "",
      note: "",
    };
    expect(parseCostItemInput({ ...base, category: "fragranza" })).toMatchObject({
      ok: true,
      value: { category: "fragranza" },
    });
    expect(parseCostItemInput({ ...base, category: "boh" }).ok).toBe(false);
  });
});
```

- [ ] **Step 2: Esegui e verifica che falliscano**

Run: `npx vitest run src/lib/costs.test.ts`
Expected: FAIL (`categoryCost` non esiste).

- [ ] **Step 3: Implementa in `costs.ts`**

Aggiungi gli import `import { CATEGORY_DEFAULT_UNIT, CATEGORY_LABELS, GENERIC_CATEGORIES, MATERIAL_CATEGORIES, type MaterialCategory } from "./material-categories";` (sostituendo l'import solo-tipo del Task 1) e:

```ts
export type CategoryCost =
  | { ok: true; unit: CostUnit; unitCostCents: number; count: number }
  | { ok: false; reason: "empty" | "mixed-units"; unit: CostUnit };

/**
 * Costo per unità di una riga generica: media delle voci della categoria con un prezzo.
 * Le voci devono avere tutte la stessa unità, altrimenti la media non ha senso.
 */
export function categoryCost(items: readonly CostItem[], category: MaterialCategory): CategoryCost {
  const inCat = items.filter((i) => i.category === category);
  const fallback = CATEGORY_DEFAULT_UNIT[category];
  if (inCat.length === 0) return { ok: false, reason: "empty", unit: fallback };
  if (new Set(inCat.map((i) => i.unit)).size > 1) {
    return { ok: false, reason: "mixed-units", unit: fallback };
  }
  const priced = inCat.filter((i) => i.pack_price_cents > 0);
  const unitCost = priced.reduce((s, i) => s + unitCostCents(i), 0);
  return {
    ok: true,
    unit: inCat[0].unit,
    unitCostCents: priced.length > 0 ? unitCost / priced.length : 0,
    count: priced.length,
  };
}
```

Sostituisci `AnalyzedLine` e la costruzione di `raw` in `analyzeProduct`:

```ts
export interface AnalyzedLine {
  /** "i:<id>" per una voce, "c:<categoria>" per una riga generica */
  key: string;
  itemId: number | null;
  category: MaterialCategory | null;
  name: string;
  unit: CostUnit;
  qty: number;
  costCents: number;
  /** Peso sul costo totale, in percentuale intera */
  sharePct: number;
  /** Costo non calcolabile o incompleto (riga generica) */
  warning: string | null;
}
```

```ts
const byId = new Map(items.map((i) => [i.id, i]));
const raw = recipe
  .filter((l) => l.product_id === product.id)
  .flatMap((l): Omit<AnalyzedLine, "sharePct">[] => {
    if (l.item_id !== null) {
      const item = byId.get(l.item_id);
      if (!item) return [];
      return [
        {
          key: `i:${item.id}`,
          itemId: item.id,
          category: null,
          name: item.name,
          unit: item.unit,
          qty: l.qty,
          costCents: lineCostCents(item, l.qty),
          warning: null,
        },
      ];
    }
    if (l.category === null) return [];
    const label = CATEGORY_LABELS[l.category];
    const c = categoryCost(items, l.category);
    const base = { key: `c:${l.category}`, itemId: null, category: l.category, qty: l.qty };
    if (!c.ok) {
      return [
        {
          ...base,
          name: label,
          unit: c.unit,
          costCents: 0,
          warning:
            c.reason === "empty"
              ? `Nessuna voce in «${label}»: costo non calcolato.`
              : `Le voci di «${label}» hanno unità diverse: costo non calcolato.`,
        },
      ];
    }
    return [
      {
        ...base,
        name: c.count > 0 ? `${label} (media di ${c.count})` : label,
        unit: c.unit,
        costCents: Math.round(c.unitCostCents * l.qty),
        warning: c.count === 0 ? `Nessun prezzo in «${label}»: costo non calcolato.` : null,
      },
    ];
  });
```

(il resto di `analyzeProduct` resta uguale: `costCents`, `lines` con `sharePct`, ordinamento.)

Sostituisci `CostItemInput`, `itemSchema` e la validazione dei prodotti:

```ts
const itemSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome della voce").max(80, "Nome troppo lungo"),
  category: z.enum(MATERIAL_CATEGORIES, { error: "Categoria non valida" }),
  unit: z.enum(COST_UNITS, { error: "Unità non valida" }),
  packQty: z.string(),
  packPrice: z.string(),
  supplier: optionalText(80, "Fornitore troppo lungo"),
  url: optionalText(500, "Link troppo lungo").refine(
    (v) => v === null || /^https?:\/\/\S+$/.test(v),
    "Il link deve iniziare con https://",
  ),
  note: optionalText(1000, "Nota troppo lunga"),
});

export interface CostItemInput {
  name: string;
  category: MaterialCategory;
  unit: CostUnit;
  packQty: number;
  packPriceCents: number;
  supplier: string | null;
  url: string | null;
  note: string | null;
}
```

In `parseCostItemInput` aggiungi `category: str(data.category)` all'oggetto passato a `safeParse` e `category` al valore restituito (`const { name, category, unit, supplier, url, note } = r.data;`).

Al posto di `CostProductInput` e `parseCostProductInput`:

```ts
export type FormulaLine =
  | { itemId: number; category: null; qty: number }
  | { itemId: null; category: MaterialCategory; qty: number };

export interface FormulaInput {
  name: string;
  description: string | null;
  lines: FormulaLine[];
}

export interface CostProductHead {
  name: string;
  description: string | null;
  salePriceCents: number;
}

/** Nuova formula: testata con prezzo + righe. */
export type CostProductInput = CostProductHead & { lines: FormulaLine[] };

const productHeadSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome del prodotto").max(60, "Nome troppo lungo"),
  description: optionalText(160, "Descrizione troppo lunga"),
});

/** Nome, descrizione e prezzo di vendita (pagina Margini e creazione della formula). */
export function parseCostProductHead(data: {
  name: unknown;
  description: unknown;
  price: unknown;
}): Parsed<CostProductHead> {
  const head = productHeadSchema.safeParse({
    name: str(data.name),
    description: str(data.description),
  });
  if (!head.success) return { ok: false, error: head.error.issues[0].message };
  const salePriceCents = parseEuroInput(str(data.price));
  if (salePriceCents === null || salePriceCents <= 0) {
    return { ok: false, error: "Prezzo di vendita non valido: usa per esempio 24,00." };
  }
  return { ok: true, value: { ...head.data, salePriceCents } };
}

/** Nome, descrizione e righe di una formula. Righe con quantità vuota = riga tolta. */
export function parseFormulaInput(data: {
  name: unknown;
  description: unknown;
  lines: { itemId?: unknown; category?: unknown; qty: unknown }[];
}): Parsed<FormulaInput> {
  const head = productHeadSchema.safeParse({
    name: str(data.name),
    description: str(data.description),
  });
  if (!head.success) return { ok: false, error: head.error.issues[0].message };
  const lines: FormulaLine[] = [];
  const seen = new Set<string>();
  for (const l of data.lines) {
    if (str(l.qty).trim() === "") continue;
    const qty = parseQty(str(l.qty));
    if (qty === null) return { ok: false, error: "Quantità non valida: usa per esempio 182,26." };
    let line: FormulaLine;
    if (l.category !== undefined && l.category !== null && l.category !== "") {
      const category = l.category;
      if (!(GENERIC_CATEGORIES as readonly unknown[]).includes(category)) {
        return { ok: false, error: "Riga generica non valida." };
      }
      line = { itemId: null, category: category as MaterialCategory, qty };
    } else {
      const itemId = Number(l.itemId);
      if (!Number.isInteger(itemId) || itemId <= 0) return { ok: false, error: "Voce non valida." };
      line = { itemId, category: null, qty };
    }
    const key = line.itemId !== null ? `i:${line.itemId}` : `c:${line.category}`;
    if (seen.has(key))
      return { ok: false, error: "La stessa voce compare due volte nella formula." };
    seen.add(key);
    lines.push(line);
  }
  if (lines.length === 0) return { ok: false, error: "La formula deve avere almeno una riga." };
  return { ok: true, value: { ...head.data, lines } };
}
```

- [ ] **Step 4: Scrivi i test del repository**

In `src/lib/costs-repo.test.ts`: aggiorna la fixture `wood` con `category: "altro" as const`; sostituisci il test "modifica prezzo e ricetta del prodotto" e quelli che usano `updateCostProduct` con:

```ts
it("formula con riga di categoria e testata modificata a parte", async () => {
  const db = await seeded();
  const { items, products } = await getCostData(db);
  const legno = items.find((i) => i.name === "Legno")!;
  await updateFormula(
    db,
    products[0].id,
    {
      name: "Pacchetto",
      description: null,
      lines: [
        { itemId: legno.id, category: null, qty: 3 },
        { itemId: null, category: "fragranza", qty: 2 },
        { itemId: 999, category: null, qty: 1 }, // voce inesistente: ignorata
      ],
    },
    null,
  );
  await updateCostProductHead(
    db,
    products[0].id,
    { name: "Pacco", description: "x", salePriceCents: 650 },
    null,
  );
  const data = await getCostData(db);
  expect(data.products[0]).toMatchObject({
    name: "Pacco",
    description: "x",
    sale_price_cents: 650,
  });
  expect(data.recipe).toEqual([
    { product_id: products[0].id, item_id: legno.id, category: null, qty: 3 },
    { product_id: products[0].id, item_id: null, category: "fragranza", qty: 2 },
  ]);
});

it("voce e prodotto non si eliminano se usati da una produzione", async () => {
  const db = await seeded();
  const { items, products } = await getCostData(db);
  const bag = items.find((i) => i.name === "Bustina")!;
  db.raw.exec(
    `INSERT INTO productions (product_id, fragrance_item_id, qty, created_at)
       VALUES (${products[0].id}, ${bag.id}, 1, '2026-01-01')`,
  );
  expect(await deleteCostItem(db, bag.id)).toBe(false);
  expect(await deleteCostProduct(db, products[0].id)).toBe(false);
});
```

(Il test esistente su `createCostProduct` passa le righe nella forma `{ itemId, category: null, qty }`; quello su `deleteCostProduct` controlla anche `toBe(true)` come valore restituito.)

- [ ] **Step 5: Implementa nel repository**

In `src/lib/costs-repo.ts`:

```ts
import type {
  CostData-related imports invariati,
  CostProductHead,
  CostProductInput,
  FormulaInput,
  FormulaLine,
} from "./costs";
```

`addCostItem` e `updateCostItem` scrivono anche `category` (colonna e `bind(v.category)` nella stessa posizione). Sostituisci `deleteCostItem`, `recipeInserts`, `createCostProduct`, `updateCostProduct`, `deleteCostProduct`:

```ts
/** Elimina una voce solo se nessuna formula né produzione la usa (i movimenti se ne vanno con lei). */
export async function deleteCostItem(db: D1Database, id: number): Promise<boolean> {
  const used = await db
    .prepare(
      `SELECT 1 AS x FROM cost_recipe_lines WHERE item_id = ?1
       UNION ALL SELECT 1 FROM productions WHERE fragrance_item_id = ?1 LIMIT 1`,
    )
    .bind(id)
    .first();
  if (used) return false;
  await db.prepare("DELETE FROM cost_items WHERE id = ?").bind(id).run();
  return true;
}

const recipeInserts = (
  db: D1Database,
  productWhere: { sql: string; value: unknown },
  lines: FormulaLine[],
) =>
  lines.map((l) =>
    l.itemId !== null
      ? db
          .prepare(
            `INSERT INTO cost_recipe_lines (product_id, item_id, qty)
             SELECT p.id, i.id, ? FROM cost_products p, cost_items i
             WHERE ${productWhere.sql} AND i.id = ?`,
          )
          .bind(l.qty, productWhere.value, l.itemId)
      : db
          .prepare(
            `INSERT INTO cost_recipe_lines (product_id, category, qty)
             SELECT p.id, ?, ? FROM cost_products p WHERE ${productWhere.sql}`,
          )
          .bind(l.category, l.qty, productWhere.value),
  );

/** Nuova formula con prezzo e righe, tutto insieme; in fondo all'elenco. */
export async function createCostProduct(db: D1Database, v: CostProductInput, by: number | null) {
  const code = `app-${crypto.randomUUID()}`;
  await db.batch([
    db
      .prepare(
        `INSERT INTO cost_products (code, name, description, sale_price_cents, sort, updated_at, updated_by)
         VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort), -1) + 1 FROM cost_products), ?, ?)`,
      )
      .bind(code, v.name, v.description, v.salePriceCents, now(), by),
    ...recipeInserts(db, { sql: "p.code = ?", value: code }, v.lines),
  ]);
}

/** Nome, descrizione e prezzo (pagina Margini). */
export async function updateCostProductHead(
  db: D1Database,
  id: number,
  v: CostProductHead,
  by: number | null,
) {
  await db
    .prepare(
      `UPDATE cost_products SET name = ?, description = ?, sale_price_cents = ?, updated_at = ?,
       updated_by = ? WHERE id = ?`,
    )
    .bind(v.name, v.description, v.salePriceCents, now(), by, id)
    .run();
}

/** Nome, descrizione e righe della formula (pagina Produzione); il prezzo non cambia. */
export async function updateFormula(
  db: D1Database,
  id: number,
  v: FormulaInput,
  by: number | null,
) {
  await db.batch([
    db
      .prepare(
        "UPDATE cost_products SET name = ?, description = ?, updated_at = ?, updated_by = ? WHERE id = ?",
      )
      .bind(v.name, v.description, now(), by, id),
    db.prepare("DELETE FROM cost_recipe_lines WHERE product_id = ?").bind(id),
    ...recipeInserts(db, { sql: "p.id = ?", value: id }, v.lines),
  ]);
}

/** Elimina prodotto e formula, solo se nessuna produzione lo usa. */
export async function deleteCostProduct(db: D1Database, id: number): Promise<boolean> {
  const used = await db
    .prepare("SELECT 1 AS x FROM productions WHERE product_id = ? LIMIT 1")
    .bind(id)
    .first();
  if (used) return false;
  await db.batch([
    db.prepare("DELETE FROM cost_recipe_lines WHERE product_id = ?").bind(id),
    db.prepare("DELETE FROM cost_products WHERE id = ?").bind(id),
  ]);
  return true;
}
```

- [ ] **Step 6: Esegui i test**

Run: `npx vitest run src/lib/costs.test.ts src/lib/costs-repo.test.ts`
Expected: PASS. (`npm run typecheck` segnalerà ancora `costi/*.tsx`: si sistemano nel Task 7.)

---

### Task 3: Calcoli della produzione (`materials.ts`)

**Files:**

- Create: `src/lib/materials.ts`
- Test: `src/lib/materials.test.ts`

**Interfaces:**

- Consumes: `CostItem`, `CostProduct`, `RecipeLine`, `categoryCost`, `parseQty`, `Parsed` (Task 1–2), `CATEGORY_LABELS`.
- Produces:
  - `ceilUnit(x: number): number`, `round3(x: number): number`
  - `interface Need { item: CostItem; perPiece: number }`
  - `formulaNeeds(productId: number, recipe: readonly RecipeLine[], items: readonly CostItem[], fragranceId: number | null): Parsed<Need[]>`
  - `needsFragrance(productId: number, recipe: readonly RecipeLine[]): boolean`
  - `totalFor(perPiece: number, qty: number): number` (= `ceilUnit(perPiece * qty)`)
  - `maxPieces(needs: Need[]): { pieces: number; limiting: Need | null }`
  - `interface ProducibleRow { productId: number; productName: string; fragrance: CostItem | null; pieces: number; limitingName: string | null; piecesWithoutFragrance: number | null; error: string | null }`
  - `producibleTable(products: readonly CostProduct[], recipe: readonly RecipeLine[], items: readonly CostItem[]): ProducibleRow[]`
  - `interface Shortage { item: CostItem; need: number; stock: number }`, `shortages(needs: Need[], qty: number): Shortage[]`
  - `interface PlanLine { productId: number; fragranceId: number | null; qty: number }`, `encodePlan(lines: PlanLine[]): string`, `decodePlan(text: string | null | undefined): PlanLine[]`
  - `interface ShoppingRow { item: CostItem; need: number; stock: number; missing: number; packs: number; costCents: number }`, `interface SupplierGroup { supplier: string | null; rows: ShoppingRow[]; totalCents: number }`, `interface ShoppingList { groups: SupplierGroup[]; enough: ShoppingRow[]; totalCents: number; errors: string[] }`, `shoppingList(plan: PlanLine[], products, recipe, items): ShoppingList`
  - `parseArrivalInput(data: { amount: unknown; mode: unknown; note: unknown }, item: Pick<CostItem, "pack_qty">): Parsed<{ delta: number; note: string | null }>`
  - `parseCountInput(data: { counted: unknown; note: unknown }): Parsed<{ counted: number; note: string | null }>`
  - `parseProductionInput(data: { productId: unknown; fragranceId: unknown; qty: unknown }): Parsed<PlanLine>`

- [ ] **Step 1: Scrivi i test**

`src/lib/materials.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import type { CostItem, CostProduct, RecipeLine } from "./costs";
import {
  ceilUnit,
  decodePlan,
  encodePlan,
  formulaNeeds,
  maxPieces,
  parseArrivalInput,
  parseCountInput,
  parseProductionInput,
  producibleTable,
  shoppingList,
  shortages,
  totalFor,
} from "./materials";

const mat = (id: number, name: string, over: Partial<CostItem> = {}): CostItem => ({
  id,
  code: null,
  name,
  unit: "pz",
  pack_qty: 1,
  pack_price_cents: 100,
  supplier: null,
  url: null,
  note: null,
  category: "altro",
  stock_qty: 0,
  updated_at: "2026-01-01",
  updated_by: null,
  ...over,
});
const prod = (id: number, name: string): CostProduct => ({
  id,
  code: null,
  name,
  description: null,
  sale_price_cents: 2000,
  sort: id,
  updated_at: "2026-01-01",
  updated_by: null,
});

// Valori di esempio, non dati veri
const cera = mat(1, "Cera", {
  unit: "g",
  pack_qty: 5000,
  pack_price_cents: 4000,
  stock_qty: 1000,
  supplier: "Candele Srl",
});
const bicchiere = mat(2, "Bicchiere", {
  stock_qty: 3,
  pack_qty: 12,
  pack_price_cents: 1200,
  supplier: "Vetri",
});
const lavanda = mat(3, "Lavanda", {
  unit: "g",
  category: "fragranza",
  stock_qty: 100,
  pack_qty: 100,
  pack_price_cents: 600,
  supplier: "Candele Srl",
});
const fico = mat(4, "Fico", {
  unit: "g",
  category: "fragranza",
  stock_qty: 10,
  pack_qty: 100,
  pack_price_cents: 600,
});
const items = [cera, bicchiere, lavanda, fico];
const candela = prod(7, "Candela");
const recipe: RecipeLine[] = [
  { product_id: 7, item_id: 1, category: null, qty: 180 },
  { product_id: 7, item_id: 2, category: null, qty: 1 },
  { product_id: 7, item_id: null, category: "fragranza", qty: 18.5 },
];

describe("arrotondamenti", () => {
  it("per eccesso all'unità, senza farsi ingannare dai decimali", () => {
    expect(ceilUnit(25.05)).toBe(26);
    expect(ceilUnit(0.1 * 3 * 10)).toBe(3); // 3.0000000000000004
    expect(totalFor(8.35, 3)).toBe(26);
    expect(totalFor(25.4, 10)).toBe(254);
  });
});

describe("fabbisogni e pezzi realizzabili", () => {
  it("la riga fragranza diventa la fragranza scelta", () => {
    const r = formulaNeeds(7, recipe, items, 3);
    expect(r.ok && r.needs.map((n) => [n.item.name, n.perPiece])).toEqual([
      ["Cera", 180],
      ["Bicchiere", 1],
      ["Lavanda", 18.5],
    ]);
  });

  it("senza fragranza o con una voce che non è fragranza: errore", () => {
    expect(formulaNeeds(7, recipe, items, null)).toEqual({
      ok: false,
      error: "Scegli la fragranza.",
    });
    expect(formulaNeeds(7, recipe, items, 1)).toEqual({
      ok: false,
      error: "Fragranza non valida.",
    });
  });

  it("fragranze con unità diverse: errore", () => {
    const misto = [...items, mat(5, "Ambra", { unit: "ml", category: "fragranza" })];
    expect(formulaNeeds(7, recipe, misto, 3)).toEqual({
      ok: false,
      error: "Le fragranze hanno unità diverse: usa la stessa per tutte.",
    });
  });

  it("pezzi per difetto e voce limitante, coerenti con l'arrotondamento per eccesso", () => {
    const r = formulaNeeds(7, recipe, items, 3);
    if (!r.ok) throw new Error();
    // cera 1000/180 = 5, bicchieri 3, lavanda 100/18,5 = 5 → 3 per i bicchieri
    expect(maxPieces(r.needs)).toMatchObject({
      pieces: 3,
      limiting: { item: { name: "Bicchiere" } },
    });
    // 25,5 g con 8,5 g a pezzo: 3 pezzi = 25,5 → 26 g per eccesso, non bastano → 2
    const one = [{ item: mat(9, "X", { unit: "g", stock_qty: 25.5 }), perPiece: 8.5 }];
    expect(maxPieces(one).pieces).toBe(2);
    expect(maxPieces([{ item: mat(9, "X", { stock_qty: -4 }), perPiece: 1 }]).pieces).toBe(0);
  });

  it("tabella formula × fragranza con il massimo senza fragranza", () => {
    const rows = producibleTable([candela], recipe, items);
    expect(
      rows.map((r) => [r.fragrance?.name, r.pieces, r.limitingName, r.piecesWithoutFragrance]),
    ).toEqual([
      ["Fico", 0, "Fico", 3],
      ["Lavanda", 3, "Bicchiere", 3],
    ]);
  });

  it("formula con fragranza ma nessuna fragranza in archivio: messaggio", () => {
    const rows = producibleTable([candela], recipe, [cera, bicchiere]);
    expect(rows).toEqual([
      expect.objectContaining({
        productName: "Candela",
        pieces: 0,
        error: "Nessuna fragranza tra le materie prime.",
      }),
    ]);
  });

  it("mancanze per una produzione", () => {
    const r = formulaNeeds(7, recipe, items, 4);
    if (!r.ok) throw new Error();
    expect(shortages(r.needs, 2).map((s) => [s.item.name, s.need, s.stock])).toEqual([
      ["Fico", 37, 10],
    ]);
  });
});

describe("piano e lista della spesa", () => {
  it("codifica e decodifica, righe non valide ignorate", () => {
    const plan = [
      { productId: 7, fragranceId: 3, qty: 20 },
      { productId: 8, fragranceId: null, qty: 5 },
    ];
    expect(encodePlan(plan)).toBe("7:3:20,8::5");
    expect(decodePlan("7:3:20,8::5")).toEqual(plan);
    expect(decodePlan("abc,7:3:0,7:x:2,9::3")).toEqual([
      { productId: 9, fragranceId: null, qty: 3 },
    ]);
    expect(decodePlan(undefined)).toEqual([]);
  });

  it("confezioni da comprare per fornitore, voci già in casa a parte", () => {
    const list = shoppingList(
      [
        { productId: 7, fragranceId: 3, qty: 10 },
        { productId: 7, fragranceId: 3, qty: 2 },
        { productId: 99, fragranceId: null, qty: 1 },
      ],
      [candela],
      recipe,
      items,
    );
    // 12 candele: cera 2160 g (ho 1000 → mancano 1160 → 1 scatola da 5000), bicchieri 12 (ho 3 → 9 → 1 cartone da 12),
    // lavanda 222 g (ho 100 → 122 → 2 da 100)
    expect(
      list.groups.map((g) => [
        g.supplier,
        g.rows.map((r) => [r.item.name, r.missing, r.packs]),
        g.totalCents,
      ]),
    ).toEqual([
      [
        "Candele Srl",
        [
          ["Cera", 1160, 1],
          ["Lavanda", 122, 2],
        ],
        4000 + 1200,
      ],
      ["Vetri", [["Bicchiere", 9, 1]], 1200],
    ]);
    expect(list.totalCents).toBe(6400);
    expect(list.enough).toEqual([]);
    expect(list.errors).toEqual([
      "Una riga del piano usa una formula che non esiste più: ignorata.",
    ]);
  });

  it("voci sufficienti e giacenza negativa contata come zero", () => {
    const list = shoppingList(
      [{ productId: 7, fragranceId: 3, qty: 1 }],
      [candela],
      recipe,
      items.map((i) => (i.id === 2 ? { ...i, stock_qty: -2 } : i)),
    );
    expect(list.enough.map((r) => r.item.name)).toEqual(["Cera", "Lavanda"]);
    expect(list.groups[0].rows[0]).toMatchObject({ need: 1, stock: -2, missing: 1, packs: 1 });
  });
});

describe("moduli dei movimenti", () => {
  it("arrivo in confezioni o in unità, con la virgola", () => {
    expect(
      parseArrivalInput({ amount: "2,5", mode: "packs", note: "" }, { pack_qty: 500 }),
    ).toEqual({
      ok: true,
      value: { delta: 1250, note: null },
    });
    expect(
      parseArrivalInput({ amount: "300", mode: "units", note: "DDT 12" }, { pack_qty: 500 }),
    ).toEqual({
      ok: true,
      value: { delta: 300, note: "DDT 12" },
    });
    expect(parseArrivalInput({ amount: "0", mode: "units", note: "" }, { pack_qty: 1 }).ok).toBe(
      false,
    );
  });

  it("conteggio: zero ammesso, negativo no", () => {
    expect(parseCountInput({ counted: "0", note: "" })).toEqual({
      ok: true,
      value: { counted: 0, note: null },
    });
    expect(parseCountInput({ counted: "1250,5", note: "" })).toMatchObject({
      ok: true,
      value: { counted: 1250.5 },
    });
    expect(parseCountInput({ counted: "-3", note: "" }).ok).toBe(false);
  });

  it("produzione: pezzi interi da 1 a 10000", () => {
    expect(parseProductionInput({ productId: 7, fragranceId: "3", qty: "12" })).toEqual({
      ok: true,
      value: { productId: 7, fragranceId: 3, qty: 12 },
    });
    expect(parseProductionInput({ productId: 7, fragranceId: "", qty: "1" })).toMatchObject({
      ok: true,
      value: { fragranceId: null },
    });
    expect(parseProductionInput({ productId: 7, fragranceId: "", qty: "1,5" }).ok).toBe(false);
  });
});
```

- [ ] **Step 2: Esegui e verifica che falliscano**

Run: `npx vitest run src/lib/materials.test.ts`
Expected: FAIL ("Cannot find module './materials'").

- [ ] **Step 3: Implementa**

`src/lib/materials.ts`:

```ts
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
    // con l'arrotondamento per eccesso del consumo, l'ultimo pezzo potrebbe non bastare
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
      without: number | null,
    ): ProducibleRow => {
      if (!r.ok) {
        return {
          ...base,
          fragrance,
          pieces: 0,
          limitingName: null,
          piecesWithoutFragrance: without,
          error: r.error,
        };
      }
      const m = maxPieces(r.value);
      return {
        ...base,
        fragrance,
        pieces: m.pieces,
        limitingName: m.limiting?.item.name ?? null,
        piecesWithoutFragrance: without,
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
        error: "Nessuna fragranza tra le materie prime.",
      });
      continue;
    }
    const others = recipe
      .filter((l) => l.product_id === p.id && l.item_id !== null && byId.has(l.item_id))
      .map((l) => ({ item: byId.get(l.item_id!)!, perPiece: l.qty }));
    const without = others.length > 0 ? maxPieces(others).pieces : null;
    for (const f of fragrances) rows.push(row(f, formulaNeeds(p.id, recipe, items, f.id), without));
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
      errors.push("Una riga del piano usa una formula che non esiste più: ignorata.");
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
  const groupsMap = new Map<string | null, ShoppingRow[]>();
  for (const r of rows.filter((x) => x.packs > 0)) {
    const key = r.item.supplier?.trim() || null;
    groupsMap.set(key, [...(groupsMap.get(key) ?? []), r]);
  }
  const groups = [...groupsMap.entries()]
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
const note = (v: unknown) => {
  const t = str(v).trim().slice(0, 200);
  return t === "" ? null : t;
};

/** Merce arrivata: in confezioni (predefinito) o nell'unità della voce. */
export function parseArrivalInput(
  data: { amount: unknown; mode: unknown; note: unknown },
  item: Pick<CostItem, "pack_qty">,
): Parsed<{ delta: number; note: string | null }> {
  const amount = parseQty(str(data.amount));
  if (amount === null)
    return { ok: false, error: "Quantità non valida: usa per esempio 2 oppure 2,5." };
  const delta = str(data.mode) === "units" ? amount : round3(amount * item.pack_qty);
  return { ok: true, value: { delta, note: note(data.note) } };
}

/** Giacenza contata (zero ammesso). */
export function parseCountInput(data: { counted: unknown; note: unknown }): Parsed<{
  counted: number;
  note: string | null;
}> {
  const t = str(data.counted).trim();
  const counted = /^0+([,.]0{1,3})?$/.test(t) ? 0 : parseQty(t);
  if (counted === null)
    return { ok: false, error: "Giacenza non valida: usa per esempio 1250 o 0." };
  return { ok: true, value: { counted, note: note(data.note) } };
}

export function parseProductionInput(data: {
  productId: unknown;
  fragranceId: unknown;
  qty: unknown;
}): Parsed<PlanLine> {
  const productId = Number(data.productId);
  if (!Number.isInteger(productId) || productId <= 0)
    return { ok: false, error: "Scegli la formula." };
  const f = str(data.fragranceId).trim();
  const fragranceId = f === "" ? null : Number(f);
  if (fragranceId !== null && (!Number.isInteger(fragranceId) || fragranceId <= 0)) {
    return { ok: false, error: "Fragranza non valida." };
  }
  const q = str(data.qty).trim();
  const qty = /^\d{1,5}$/.test(q) ? Number(q) : NaN;
  if (!(qty >= 1 && qty <= MAX_PIECES))
    return { ok: false, error: "Pezzi: un numero intero da 1 a 10000." };
  return { ok: true, value: { productId, fragranceId, qty } };
}
```

- [ ] **Step 4: Esegui i test**

Run: `npx vitest run src/lib/materials.test.ts`
Expected: PASS. Se un'attesa numerica non torna, ricontrolla il calcolo a mano nel commento del test prima di cambiare il codice.

---

### Task 4: Repository della produzione (`materials-repo.ts`)

**Files:**

- Create: `src/lib/materials-repo.ts`
- Test: `src/lib/materials-repo.test.ts`

**Interfaces:**

- Consumes: `getCostData`, `CostData`, `addCostItem` (Task 2), `Need`, `totalFor`, `round3` (Task 3).
- Produces:
  - `type MovementReason = "arrivo" | "correzione" | "uso_altro" | "produzione" | "annullo_produzione"`
  - `interface MovementRow { id: number; item_id: number; item_name: string; unit: CostUnit; delta: number; reason: MovementReason; production_id: number | null; note: string | null; created_at: string; created_by_name: string | null }`
  - `interface ProductionRow { id: number; product_id: number; product_name: string; fragrance_item_id: number | null; fragrance_name: string | null; qty: number; created_at: string; created_by_name: string | null; cancelled_at: string | null }`
  - `interface ProductionData extends CostData { productions: ProductionRow[]; movements: MovementRow[] }`
  - `getProductionData(db): Promise<ProductionData>` (ultime 10 produzioni, ultimi 100 movimenti)
  - `addMaterial(db, v: CostItemInput, initialStock: number, by): Promise<void>`
  - `recordArrival(db, itemId: number, delta: number, note: string | null, by): Promise<boolean>`
  - `recordCount(db, itemId: number, counted: number, note: string | null, by): Promise<boolean>`
  - `recordProduction(db, line: PlanLine, needs: Need[], by): Promise<void>`
  - `cancelProduction(db, id: number, by): Promise<"ok" | "missing" | "already">`

- [ ] **Step 1: Scrivi i test**

`src/lib/materials-repo.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getCostData } from "./costs-repo";
import { createTestDb } from "./db/sqlite-test";
import { formulaNeeds } from "./materials";
import {
  addMaterial,
  cancelProduction,
  getProductionData,
  recordArrival,
  recordCount,
  recordProduction,
} from "./materials-repo";

const base = {
  unit: "g" as const,
  packQty: 500,
  packPriceCents: 1000,
  supplier: null,
  url: null,
  note: null,
};

async function seeded() {
  const db = createTestDb();
  await addMaterial(db, { ...base, name: "Cera", category: "cera" }, 1000, 1);
  await addMaterial(db, { ...base, name: "Lavanda", category: "fragranza", packQty: 100 }, 0, 1);
  db.raw.exec(
    `INSERT INTO cost_products (name, sale_price_cents, updated_at) VALUES ('Candela', 2000, 'x');
     INSERT INTO cost_recipe_lines (product_id, item_id, qty) VALUES (1, 1, 180);
     INSERT INTO cost_recipe_lines (product_id, category, qty) VALUES (1, 'fragranza', 8.35);`,
  );
  return db;
}

const stock = async (db: ReturnType<typeof createTestDb>) =>
  Object.fromEntries((await getCostData(db)).items.map((i) => [i.name, i.stock_qty]));

describe("produzione su D1", () => {
  it("giacenza iniziale come correzione, poi arrivo e conteggio", async () => {
    const db = await seeded();
    expect(await stock(db)).toEqual({ Cera: 1000, Lavanda: 0 });
    const { items } = await getCostData(db);
    const lavanda = items.find((i) => i.name === "Lavanda")!;
    expect(await recordArrival(db, lavanda.id, 250, "DDT 1", 1)).toBe(true);
    expect(await recordCount(db, lavanda.id, 240.5, null, 1)).toBe(true);
    expect(await recordArrival(db, 999, 1, null, 1)).toBe(false);
    expect(await stock(db)).toEqual({ Cera: 1000, Lavanda: 240.5 });
    const { movements } = await getProductionData(db);
    expect(movements.map((m) => [m.item_name, m.reason, m.delta, m.note])).toEqual([
      ["Lavanda", "correzione", -9.5, null],
      ["Lavanda", "arrivo", 250, "DDT 1"],
      ["Cera", "correzione", 1000, "Giacenza iniziale"],
    ]);
  });

  it("conteggio uguale alla giacenza: nessun movimento", async () => {
    const db = await seeded();
    const cera = (await getCostData(db)).items.find((i) => i.name === "Cera")!;
    await recordCount(db, cera.id, 1000, null, 1);
    expect((await getProductionData(db)).movements).toHaveLength(1);
  });

  it("produzione scala per eccesso, annullamento una sola volta", async () => {
    const db = await seeded();
    const data = await getCostData(db);
    const lavanda = data.items.find((i) => i.name === "Lavanda")!;
    await recordArrival(db, lavanda.id, 100, null, 1);
    const r = formulaNeeds(1, data.recipe, (await getCostData(db)).items, lavanda.id);
    if (!r.ok) throw new Error(r.error);
    await recordProduction(db, { productId: 1, fragranceId: lavanda.id, qty: 3 }, r.value, 1);
    // cera 540; lavanda 3 × 8,35 = 25,05 → 26
    expect(await stock(db)).toEqual({ Cera: 460, Lavanda: 74 });
    const { productions } = await getProductionData(db);
    expect(productions).toMatchObject([
      { product_name: "Candela", fragrance_name: "Lavanda", qty: 3, cancelled_at: null },
    ]);

    expect(await cancelProduction(db, productions[0].id, 1)).toBe("ok");
    expect(await cancelProduction(db, productions[0].id, 1)).toBe("already");
    expect(await cancelProduction(db, 999, 1)).toBe("missing");
    expect(await stock(db)).toEqual({ Cera: 1000, Lavanda: 100 });
  });

  it("produzione forzata: la giacenza può andare sotto zero", async () => {
    const db = await seeded();
    const data = await getCostData(db);
    const lavanda = data.items.find((i) => i.name === "Lavanda")!;
    const r = formulaNeeds(1, data.recipe, data.items, lavanda.id);
    if (!r.ok) throw new Error(r.error);
    await recordProduction(db, { productId: 1, fragranceId: lavanda.id, qty: 1 }, r.value, 1);
    expect((await stock(db)).Lavanda).toBe(-9);
  });
});
```

- [ ] **Step 2: Esegui e verifica che falliscano**

Run: `npx vitest run src/lib/materials-repo.test.ts`
Expected: FAIL ("Cannot find module './materials-repo'").

- [ ] **Step 3: Implementa**

`src/lib/materials-repo.ts`:

```ts
import type { CostItemInput, CostUnit } from "./costs";
import { getCostData, type CostData } from "./costs-repo";
import type { D1Database } from "./db/d1";
import { round3, totalFor, type Need, type PlanLine } from "./materials";

export type MovementReason =
  "arrivo" | "correzione" | "uso_altro" | "produzione" | "annullo_produzione";

export interface MovementRow {
  id: number;
  item_id: number;
  item_name: string;
  unit: CostUnit;
  delta: number;
  reason: MovementReason;
  production_id: number | null;
  note: string | null;
  created_at: string;
  created_by_name: string | null;
}

export interface ProductionRow {
  id: number;
  product_id: number;
  product_name: string;
  fragrance_item_id: number | null;
  fragrance_name: string | null;
  qty: number;
  created_at: string;
  created_by_name: string | null;
  cancelled_at: string | null;
}

export interface ProductionData extends CostData {
  productions: ProductionRow[];
  movements: MovementRow[];
}

const now = () => new Date().toISOString();

/** Tutto quello che serve alla pagina Produzione. */
export async function getProductionData(db: D1Database): Promise<ProductionData> {
  const [cost, productions, movements] = await Promise.all([
    getCostData(db),
    db
      .prepare(
        `SELECT p.id, p.product_id, c.name AS product_name, p.fragrance_item_id, f.name AS fragrance_name,
           p.qty, p.created_at, u.display_name AS created_by_name, p.cancelled_at
         FROM productions p JOIN cost_products c ON c.id = p.product_id
         LEFT JOIN cost_items f ON f.id = p.fragrance_item_id
         LEFT JOIN users u ON u.id = p.created_by
         ORDER BY p.id DESC LIMIT 10`,
      )
      .all<ProductionRow>(),
    db
      .prepare(
        `SELECT m.id, m.item_id, i.name AS item_name, i.unit, m.delta, m.reason, m.production_id, m.note,
           m.created_at, u.display_name AS created_by_name
         FROM material_movements m JOIN cost_items i ON i.id = m.item_id
         LEFT JOIN users u ON u.id = m.created_by
         ORDER BY m.id DESC LIMIT 100`,
      )
      .all<MovementRow>(),
  ]);
  return { ...cost, productions: productions.results, movements: movements.results };
}

/** Nuova materia prima, con la giacenza iniziale come primo movimento (se > 0). */
export async function addMaterial(
  db: D1Database,
  v: CostItemInput,
  initialStock: number,
  by: number | null,
) {
  const code = `app-${crypto.randomUUID()}`;
  const at = now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, supplier, url, note,
           stock_qty, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        code,
        v.name,
        v.category,
        v.unit,
        v.packQty,
        v.packPriceCents,
        v.supplier,
        v.url,
        v.note,
        round3(initialStock),
        at,
        by,
      ),
    db
      .prepare(
        `INSERT INTO material_movements (item_id, delta, reason, note, created_at, created_by)
         SELECT id, stock_qty, 'correzione', 'Giacenza iniziale', ?, ? FROM cost_items
         WHERE code = ? AND stock_qty <> 0`,
      )
      .bind(at, by, code),
  ]);
}

const exists = async (db: D1Database, id: number) =>
  (await db.prepare("SELECT 1 AS x FROM cost_items WHERE id = ?").bind(id).first()) !== null;

/** Merce arrivata: giacenza + delta. */
export async function recordArrival(
  db: D1Database,
  itemId: number,
  delta: number,
  note: string | null,
  by: number | null,
): Promise<boolean> {
  if (!(await exists(db, itemId))) return false;
  const d = round3(delta);
  await db.batch([
    db
      .prepare(
        `INSERT INTO material_movements (item_id, delta, reason, note, created_at, created_by)
         VALUES (?, ?, 'arrivo', ?, ?, ?)`,
      )
      .bind(itemId, d, note, now(), by),
    db
      .prepare("UPDATE cost_items SET stock_qty = round(stock_qty + ?, 3) WHERE id = ?")
      .bind(d, itemId),
  ]);
  return true;
}

/** Giacenza contata: il movimento è la differenza (nessun movimento se coincide). */
export async function recordCount(
  db: D1Database,
  itemId: number,
  counted: number,
  note: string | null,
  by: number | null,
): Promise<boolean> {
  if (!(await exists(db, itemId))) return false;
  const c = round3(counted);
  await db.batch([
    db
      .prepare(
        `INSERT INTO material_movements (item_id, delta, reason, note, created_at, created_by)
         SELECT id, round(? - stock_qty, 3), 'correzione', ?, ?, ? FROM cost_items
         WHERE id = ? AND round(? - stock_qty, 3) <> 0`,
      )
      .bind(c, note, now(), by, itemId, c),
    db.prepare("UPDATE cost_items SET stock_qty = ? WHERE id = ?").bind(c, itemId),
  ]);
  return true;
}

/** Produzione: una riga in productions e un movimento per voce, tutto insieme. */
export async function recordProduction(
  db: D1Database,
  line: PlanLine,
  needs: Need[],
  by: number | null,
) {
  const at = now();
  // nello stesso batch (transazione) l'ultima produzione è quella appena inserita
  const lastId = "(SELECT MAX(id) FROM productions)";
  await db.batch([
    db
      .prepare(
        `INSERT INTO productions (product_id, fragrance_item_id, qty, created_at, created_by)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(line.productId, line.fragranceId, line.qty, at, by),
    ...needs.flatMap((n) => {
      const used = totalFor(n.perPiece, line.qty);
      return [
        db
          .prepare(
            `INSERT INTO material_movements (item_id, delta, reason, production_id, created_at, created_by)
             VALUES (?, ?, 'produzione', ${lastId}, ?, ?)`,
          )
          .bind(n.item.id, -used, at, by),
        db
          .prepare("UPDATE cost_items SET stock_qty = round(stock_qty - ?, 3) WHERE id = ?")
          .bind(used, n.item.id),
      ];
    }),
  ]);
}

/**
 * Annulla una produzione: le materie prime tornano. Ogni scrittura controlla che il ritorno di
 * quella voce non ci sia già, così un doppio clic non le restituisce due volte.
 */
export async function cancelProduction(
  db: D1Database,
  id: number,
  by: number | null,
): Promise<"ok" | "missing" | "already"> {
  const row = await db
    .prepare("SELECT cancelled_at FROM productions WHERE id = ?")
    .bind(id)
    .first<{ cancelled_at: string | null }>();
  if (!row) return "missing";
  if (row.cancelled_at) return "already";
  const moves = await db
    .prepare(
      "SELECT item_id, delta FROM material_movements WHERE production_id = ? AND reason = 'produzione'",
    )
    .bind(id)
    .all<{ item_id: number; delta: number }>();
  const at = now();
  const notReturned = `NOT EXISTS (SELECT 1 FROM material_movements
    WHERE production_id = ? AND item_id = ? AND reason = 'annullo_produzione')`;
  await db.batch([
    ...moves.results.flatMap((m) => [
      db
        .prepare(
          `UPDATE cost_items SET stock_qty = round(stock_qty - ?, 3) WHERE id = ? AND ${notReturned}`,
        )
        .bind(m.delta, m.item_id, id, m.item_id),
      db
        .prepare(
          `INSERT INTO material_movements (item_id, delta, reason, production_id, created_at, created_by)
           SELECT ?, ?, 'annullo_produzione', ?, ?, ? WHERE ${notReturned}`,
        )
        .bind(m.item_id, -m.delta, id, at, by, id, m.item_id),
    ]),
    db
      .prepare(
        "UPDATE productions SET cancelled_at = ?, cancelled_by = ? WHERE id = ? AND cancelled_at IS NULL",
      )
      .bind(at, by, id),
  ]);
  return "ok";
}
```

Nota: in `addCostItem` (Task 2) la colonna `stock_qty` resta al valore predefinito 0; la pagina Produzione usa `addMaterial` per le voci nuove.

- [ ] **Step 4: Esegui i test**

Run: `npx vitest run src/lib/materials-repo.test.ts`
Expected: PASS.

---

### Task 5: Azioni server e pagina Produzione

**Files:**

- Create: `src/components/ui/field-classes.ts`
- Create: `src/app/(cassa)/produzione/actions.ts`
- Create: `src/app/(cassa)/produzione/page.tsx`
- Create: `src/app/(cassa)/produzione/producible-table.tsx`
- Create: `src/app/(cassa)/produzione/production-form.tsx`
- Create: `src/app/(cassa)/produzione/materials-list.tsx`
- Create: `src/app/(cassa)/produzione/formulas.tsx`
- Create: `src/app/(cassa)/produzione/plan-form.tsx`
- Create: `src/app/(cassa)/produzione/shopping-list-view.tsx`
- Create: `src/app/(cassa)/produzione/movements-log.tsx`
- Create: `src/app/(cassa)/produzione/format.ts`
- Modify: `src/components/layout/main-nav.tsx`

**Interfaces:**

- Consumes: tutto dai Task 1–4.
- Produces (azioni, tutte `Promise<ActionResult>` con `type ActionResult = { ok: true } | { ok: false; error: string }`):
  - `saveMaterialAction(id: number | null, data: Record<string, string>)` — campi `name, category, unit, packQty, packPrice, supplier, url, note`, e per le nuove `initialStock`
  - `deleteMaterialAction(id: number)`
  - `arrivalAction(itemId: number, data: { amount: string; mode: "packs" | "units"; note: string })`
  - `countAction(itemId: number, data: { counted: string; note: string })`
  - `productionAction(data: { productId: number; fragranceId: string; qty: string; force: boolean }): Promise<ActionResult | { ok: false; error: string; shortages: { name: string; need: string; stock: string }[] }>`
  - `cancelProductionAction(id: number)`
  - `saveFormulaAction(id: number | null, data: { name: string; description: string; price: string; lines: { itemId?: number; category?: string; qty: string }[] })`
  - `deleteFormulaAction(id: number)`
  - `format.ts`: `formatAmount(n: number, unit: CostUnit): string` ("1.250 g", "−9 g"), `formatPacks(r: ShoppingRow): string` ("1 × 5.000 g")

- [ ] **Step 1: Leggi la documentazione di Next per pagine e `searchParams`**

Run: `ls node_modules/next/dist/docs/ && grep -rl "searchParams" node_modules/next/dist/docs | head`
Leggi la pagina su `page.js` / `PageProps`: in questo progetto `searchParams` è una Promise (`const { evento } = await searchParams;` in `src/app/(cassa)/vendite/page.tsx`).

- [ ] **Step 2: Classi dei campi condivise**

`src/components/ui/field-classes.ts`:

```ts
/** Campi nativi (select, textarea) con lo stesso aspetto di Input: 16 px sul telefono contro lo zoom. */
export const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-md border border-input bg-white px-2.5 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-base";

export const TEXTAREA_CLASS =
  "w-full rounded-md border border-input bg-white px-3 py-2 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-base";
```

- [ ] **Step 3: Formattazione**

`src/app/(cassa)/produzione/format.ts`:

```ts
import { formatQty, UNIT_LABELS, type CostUnit } from "@/lib/costs";
import type { ShoppingRow } from "@/lib/materials";

/** "1.250 g", "−9 g", "3 pz" */
export const formatAmount = (n: number, unit: CostUnit) =>
  `${formatQty(n).replace("-", "−")} ${UNIT_LABELS[unit]}`;

/** "2 × 100 g" */
export const formatPacks = (r: ShoppingRow) =>
  `${r.packs} × ${formatAmount(r.item.pack_qty, r.item.unit)}`;
```

- [ ] **Step 4: Azioni server**

`src/app/(cassa)/produzione/actions.ts`:

```ts
"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { parseCostItemInput, parseCostProductHead, parseFormulaInput, parseQty } from "@/lib/costs";
import {
  createCostProduct,
  deleteCostItem,
  deleteCostProduct,
  getCostData,
  updateCostItem,
  updateFormula,
} from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";
import {
  formulaNeeds,
  parseArrivalInput,
  parseCountInput,
  parseProductionInput,
  shortages,
} from "@/lib/materials";
import {
  addMaterial,
  cancelProduction,
  recordArrival,
  recordCount,
  recordProduction,
} from "@/lib/materials-repo";
import { systemLog } from "@/lib/system-log";
import { formatAmount } from "./format";

export type ActionResult = { ok: true } | { ok: false; error: string };
export type ProductionResult =
  | ActionResult
  | { ok: false; error: string; shortages: { name: string; need: string; stock: string }[] };

const NOT_LOGGED: ActionResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: ActionResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

/** Esegue la scrittura; un errore imprevisto va nel registro di sistema e torna come messaggio. */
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

export async function saveMaterialAction(
  id: number | null,
  data: Record<string, string>,
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return { ok: false, error: "Voce non valida." };
  const parsed = parseCostItemInput(data);
  if (!parsed.ok) return parsed;
  let initial = 0;
  if (id === null && (data.initialStock ?? "").trim() !== "") {
    const q = parseQty(data.initialStock);
    if (q === null) return { ok: false, error: "Giacenza iniziale non valida." };
    initial = q;
  }
  return guarded("salvataggio materia prima", async () => {
    const db = getDb();
    if (id === null) await addMaterial(db, parsed.value, initial, me.id);
    else await updateCostItem(db, id, parsed.value, me.id);
    refresh();
    return { ok: true };
  });
}

export async function deleteMaterialAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Voce non valida." };
  return guarded("eliminazione materia prima", async () => {
    if (!(await deleteCostItem(getDb(), id))) {
      return {
        ok: false,
        error: "La voce è usata in una formula o in una produzione: non si può eliminare.",
      };
    }
    refresh();
    return { ok: true };
  });
}

export async function arrivalAction(
  itemId: number,
  data: { amount: string; mode: "packs" | "units"; note: string },
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(itemId)) return { ok: false, error: "Voce non valida." };
  return guarded("arrivo merce", async () => {
    const db = getDb();
    const item = (await getCostData(db)).items.find((i) => i.id === itemId);
    if (!item) return { ok: false, error: "Voce non trovata." };
    const parsed = parseArrivalInput(data, item);
    if (!parsed.ok) return parsed;
    await recordArrival(db, itemId, parsed.value.delta, parsed.value.note, me.id);
    refresh();
    return { ok: true };
  });
}

export async function countAction(
  itemId: number,
  data: { counted: string; note: string },
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(itemId)) return { ok: false, error: "Voce non valida." };
  const parsed = parseCountInput(data);
  if (!parsed.ok) return parsed;
  return guarded("correzione giacenza", async () => {
    if (!(await recordCount(getDb(), itemId, parsed.value.counted, parsed.value.note, me.id))) {
      return { ok: false, error: "Voce non trovata." };
    }
    refresh();
    return { ok: true };
  });
}

/** Registra una produzione; se qualcosa non basta e force è false, restituisce le mancanze. */
export async function productionAction(data: {
  productId: number;
  fragranceId: string;
  qty: string;
  force: boolean;
}): Promise<ProductionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parseProductionInput(data);
  if (!parsed.ok) return parsed;
  const line = parsed.value;
  let short: { name: string; need: string; stock: string }[] = [];
  const r = await guarded("registrazione produzione", async () => {
    const db = getDb();
    const { products, recipe, items } = await getCostData(db);
    if (!products.some((p) => p.id === line.productId))
      return { ok: false, error: "Formula non trovata." };
    const needs = formulaNeeds(line.productId, recipe, items, line.fragranceId);
    if (!needs.ok) return needs;
    const missing = shortages(needs.value, line.qty);
    if (missing.length > 0 && !data.force) {
      short = missing.map((s) => ({
        name: s.item.name,
        need: formatAmount(s.need, s.item.unit),
        stock: formatAmount(s.stock, s.item.unit),
      }));
      return { ok: false, error: "Alcune materie prime non bastano." };
    }
    await recordProduction(db, line, needs.value, me.id);
    refresh();
    return { ok: true };
  });
  return short.length > 0 && !r.ok ? { ...r, shortages: short } : r;
}

export async function cancelProductionAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Produzione non valida." };
  return guarded("annullamento produzione", async () => {
    const r = await cancelProduction(getDb(), id, me.id);
    if (r === "missing") return { ok: false, error: "Produzione non trovata." };
    refresh();
    return { ok: true }; // "already": già annullata, niente da fare
  });
}

export async function saveFormulaAction(
  id: number | null,
  data: {
    name: string;
    description: string;
    price: string;
    lines: { itemId?: number; category?: string; qty: string }[];
  },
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
      await createCostProduct(getDb(), { ...head.value, lines: formula.value.lines }, me.id);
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

Prima di scrivere la chiamata a `systemLog`, apri `src/lib/system-log.ts` e allinea i campi di `LogEntry` (livello, sorgente, messaggio, dettaglio) ai nomi veri.

- [ ] **Step 5: Tabella "Quanto posso produrre"**

`src/app/(cassa)/produzione/producible-table.tsx` (componente server):

```tsx
import type { ProducibleRow } from "@/lib/materials";
import { cn } from "@/lib/utils";

/** Pezzi realizzabili con le giacenze di oggi, per formula e fragranza. */
export function ProducibleTable({ rows }: { rows: ProducibleRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna formula: aggiungila nella sezione Formule.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-linea bg-card">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b border-linea">
            <th className="px-4 py-2 font-medium">Formula</th>
            <th className="px-4 py-2 font-medium">Fragranza</th>
            <th className="px-4 py-2 text-right font-medium">Pezzi</th>
            <th className="px-4 py-2 font-medium">Limitata da</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={`${r.productId}-${r.fragrance?.id ?? 0}`}
              className="border-b border-linea last:border-0"
            >
              <td className="px-4 py-2.5">{r.productName}</td>
              <td className="px-4 py-2.5">{r.fragrance?.name ?? "—"}</td>
              <td
                className={cn(
                  "px-4 py-2.5 text-right font-semibold tabular-nums",
                  r.pieces === 0 && "text-mattone",
                )}
              >
                {r.error ? "—" : r.pieces}
              </td>
              <td className="px-4 py-2.5 text-muted-foreground">
                {r.error ?? r.limitingName ?? "—"}
                {r.piecesWithoutFragrance !== null && r.piecesWithoutFragrance > r.pieces
                  ? ` · senza la fragranza: ${r.piecesWithoutFragrance}`
                  : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 6: Registra produzione e ultime produzioni**

`src/app/(cassa)/produzione/production-form.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import type { CostItem, CostProduct } from "@/lib/costs";
import type { ProductionRow } from "@/lib/materials-repo";
import { formatEventDateShort } from "@/lib/time";
import { cancelProductionAction, productionAction, type ProductionResult } from "./actions";

type Short = Extract<ProductionResult, { shortages: unknown }>["shortages"];

export function ProductionForm({
  formulas,
  fragrances,
}: {
  /** Formule con righe, e se chiedono la fragranza */
  formulas: (CostProduct & { needsFragrance: boolean })[];
  fragrances: CostItem[];
}) {
  const [productId, setProductId] = useState(formulas[0]?.id ?? 0);
  const [fragranceId, setFragranceId] = useState("");
  const [qty, setQty] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [short, setShort] = useState<Short | null>(null);
  const [pending, start] = useTransition();
  const formula = formulas.find((f) => f.id === productId);

  const send = (force: boolean) =>
    start(async () => {
      const r = await productionAction({ productId, fragranceId, qty, force });
      if (r.ok) {
        toast.success("Produzione registrata: giacenze aggiornate");
        setQty("");
        setShort(null);
        setError(null);
        return;
      }
      setError(r.error);
      setShort("shortages" in r ? r.shortages : null);
    });

  if (formulas.length === 0) {
    return <p className="text-sm text-muted-foreground">Aggiungi prima una formula.</p>;
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-linea bg-card p-4 md:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        send(false);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prod-formula">Formula</Label>
          <select
            id="prod-formula"
            className={SELECT_CLASS}
            value={productId}
            onChange={(e) => {
              setProductId(Number(e.target.value));
              setShort(null);
            }}
          >
            {formulas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prod-fragranza">Fragranza</Label>
          <select
            id="prod-fragranza"
            className={SELECT_CLASS}
            value={fragranceId}
            disabled={!formula?.needsFragrance}
            onChange={(e) => {
              setFragranceId(e.target.value);
              setShort(null);
            }}
          >
            <option value="">{formula?.needsFragrance ? "Scegli…" : "Non serve"}</option>
            {fragrances.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prod-qty">Pezzi</Label>
          <Input
            id="prod-qty"
            inputMode="numeric"
            value={qty}
            onChange={(e) => {
              setQty(e.target.value);
              setShort(null);
            }}
            required
          />
        </div>
      </div>
      {/* spazio riservato al messaggio: niente salti di layout */}
      <div className="min-h-5" aria-live="polite">
        {error ? (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone"
          >
            <p>{error}</p>
            {short ? (
              <>
                <ul className="list-inside list-disc">
                  {short.map((s) => (
                    <li key={s.name}>
                      {s.name}: servono {s.need}, in giacenza {s.stock}
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant="outline"
                  className="self-start max-sm:h-11"
                  onClick={() => send(true)}
                  disabled={pending}
                >
                  Registra comunque
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      <Button type="submit" className="self-start max-sm:h-11 max-sm:w-full" disabled={pending}>
        {pending ? "Registrazione…" : "Registra produzione"}
      </Button>
    </form>
  );
}

/** Ultime produzioni, annullabili con conferma. */
export function RecentProductions({ rows }: { rows: ProductionRow[] }) {
  const [confirm, setConfirm] = useState<number | null>(null);
  const [pending, start] = useTransition();
  if (rows.length === 0) return null;
  const cancel = (id: number) =>
    start(async () => {
      const r = await cancelProductionAction(id);
      if (!r.ok) toast.error(r.error);
      else toast.success("Produzione annullata: materie prime restituite");
      setConfirm(null);
    });
  return (
    <ul className="flex flex-col rounded-lg border border-linea bg-card">
      {rows.map((p) => (
        <li
          key={p.id}
          className="flex flex-col gap-2 border-b border-linea px-4 py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className={p.cancelled_at ? "text-muted-foreground line-through" : ""}>
            {p.qty} × {p.product_name}
            {p.fragrance_name ? ` · ${p.fragrance_name}` : ""}
            <span className="text-xs text-muted-foreground">
              {" "}
              · {formatEventDateShort(p.created_at.slice(0, 10))}
              {p.created_by_name ? ` · ${p.created_by_name}` : ""}
            </span>
          </span>
          {p.cancelled_at ? (
            <span className="text-xs text-muted-foreground">annullata</span>
          ) : confirm === p.id ? (
            <span className="flex gap-2 [&>button]:max-sm:h-11 [&>button]:max-sm:flex-1">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => cancel(p.id)}
                disabled={pending}
              >
                Annulla produzione
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirm(null)}
                disabled={pending}
              >
                No
              </Button>
            </span>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="self-start max-sm:h-10"
              onClick={() => setConfirm(p.id)}
            >
              Annulla
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 7: Materie prime**

`src/app/(cassa)/produzione/materials-list.tsx`: sposta qui `ItemForm` e il prezzo unitario da `src/app/(cassa)/costi/cost-items.tsx` (che verrà eliminato nel Task 7), con queste differenze:

1. Raggruppa le voci per categoria nell'ordine di `MATERIAL_CATEGORIES`, con un `<h3 className="text-sm font-semibold">{CATEGORY_LABELS[c]}</h3>` per gruppo non vuoto.
2. Ogni voce mostra in più la **giacenza** in evidenza: `formatAmount(item.stock_qty, item.unit)`, in `text-mattone` se `≤ 0`, e i pulsanti `Arrivato`, `Correggi`, `Modifica` (outline, `max-sm:h-10`, sotto il testo sul telefono). Il link "pagina del prodotto" resta com'è.
3. Nel modulo della voce: select **Categoria** (`name="category"`, opzioni da `MATERIAL_CATEGORIES` con `CATEGORY_LABELS`; per le voci nuove, cambiando categoria l'unità si imposta a `CATEGORY_DEFAULT_UNIT[c]`) e, solo per le voci nuove, campo **Giacenza iniziale** (`name="initialStock"`, facoltativo, `inputMode="decimal"`). Salvataggio con `saveMaterialAction`, eliminazione con `deleteMaterialAction`; la voce si può eliminare solo se non è in `usedIds` (testo: "Usata in una formula o in una produzione: non si può eliminare.").
4. `SELECT_CLASS` e `TEXTAREA_CLASS` da `@/components/ui/field-classes`.

Moduli di movimento (stesso file), aperti al posto della riga come `ItemForm`:

```tsx
function ArrivalForm({ item, onDone }: { item: CostItem; onDone: () => void }) {
  const [mode, setMode] = useState<"packs" | "units">("packs");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = `arr-${item.id}`;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await arrivalAction(item.id, {
            amount: String(fd.get("amount")),
            mode,
            note: String(fd.get("note")),
          });
          if (!r.ok) return setError(r.error);
          toast.success(`Arrivo registrato: ${item.name}`);
          onDone();
        });
      }}
    >
      <p className="font-medium">Arrivato: {item.name}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-amount`}>Quantità</Label>
          <Input id={`${id}-amount`} name="amount" inputMode="decimal" required autoFocus />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-mode`}>In</Label>
          <select
            id={`${id}-mode`}
            className={SELECT_CLASS}
            value={mode}
            onChange={(e) => setMode(e.target.value as "packs" | "units")}
          >
            <option value="packs">confezioni da {formatAmount(item.pack_qty, item.unit)}</option>
            <option value="units">{UNIT_LABELS[item.unit]}</option>
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-note`}>
          Nota <span className="font-normal text-muted-foreground">(facoltativa)</span>
        </Label>
        <Input id={`${id}-note`} name="note" maxLength={200} />
      </div>
      {error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvataggio…" : "Registra arrivo"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
      </div>
    </form>
  );
}
```

`CountForm` è uguale ma con un solo campo "Giacenza contata ({unità})" (`name="counted"`, `defaultValue={qtyToInput(Math.max(0, item.stock_qty))}`), nota, e `countAction(item.id, { counted, note })`; toast "Giacenza corretta".

Firma del componente: `export function MaterialsList({ items, usedIds }: { items: CostItem[]; usedIds: number[] })`, con stato `editing: { id: number | "new"; mode: "edit" | "arrival" | "count" } | null`. Pulsante "Nuova materia prima" in fondo come in `CostItems`.

- [ ] **Step 8: Formule**

`src/app/(cassa)/produzione/formulas.tsx`: elenco delle formule con le righe (`AnalyzedLine` non serve: mostra per ogni riga nome voce o "Fragranza (scelta in produzione)" e `formatAmount(qty, unit)`), pulsante **Modifica**, e **Nuova formula**. Il modulo riprende `ProductForm` di `src/app/(cassa)/costi/product-card.tsx` (stato `lines`, select "Aggiungi voce") con queste differenze:

- Le righe hanno forma `{ itemId?: number; category?: "fragranza"; qty: string }`; chiave React `itemId ?? category`.
- La select "Aggiungi voce" ha come prima opzione `<option value="c:fragranza">Fragranza (scelta in produzione)</option>` (se non già presente) e poi le voci per id (`value={"i:" + id}`), raggruppate con `<optgroup label={CATEGORY_LABELS[c]}>`.
- Campo **Prezzo di vendita** solo per le formule nuove (nota sotto: "Il prezzo poi si cambia in Margini").
- Salvataggio con `saveFormulaAction(id, { name, description, price, lines })`; eliminazione con conferma tramite `deleteFormulaAction` (errore se ci sono produzioni).
- Firma: `export function Formulas({ products, recipe, items }: { products: CostProduct[]; recipe: RecipeLine[]; items: CostItem[] })`.

- [ ] **Step 9: Piano e lista della spesa**

`src/app/(cassa)/produzione/plan-form.tsx`:

```tsx
"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import type { CostItem, CostProduct } from "@/lib/costs";
import { encodePlan, type PlanLine } from "@/lib/materials";

type Row = { productId: number; fragranceId: string; qty: string };

/** Il piano vive nell'indirizzo (?piano=…): la lista sotto si ricalcola sul server. */
export function PlanForm({
  formulas,
  fragrances,
  plan,
}: {
  formulas: (CostProduct & { needsFragrance: boolean })[];
  fragrances: CostItem[];
  plan: PlanLine[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(
    plan.length > 0
      ? plan.map((l) => ({
          productId: l.productId,
          fragranceId: l.fragranceId ? String(l.fragranceId) : "",
          qty: String(l.qty),
        }))
      : [{ productId: formulas[0]?.id ?? 0, fragranceId: "", qty: "" }],
  );

  const apply = (next: Row[]) => {
    setRows(next);
    const lines: PlanLine[] = next
      .filter((r) => /^\d{1,5}$/.test(r.qty.trim()) && Number(r.qty) > 0)
      .map((r) => ({
        productId: r.productId,
        fragranceId: r.fragranceId ? Number(r.fragranceId) : null,
        qty: Number(r.qty),
      }));
    const q = encodePlan(lines);
    router.replace(q ? `/produzione?piano=${q}#piano` : "/produzione#piano", { scroll: false });
  };
  const set = (i: number, patch: Partial<Row>) =>
    apply(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-linea bg-card p-4 md:p-5">
      {rows.map((r, i) => {
        const f = formulas.find((x) => x.id === r.productId);
        return (
          <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[2fr_2fr_6rem_auto]">
            <select
              aria-label="Formula"
              className={SELECT_CLASS}
              value={r.productId}
              onChange={(e) => set(i, { productId: Number(e.target.value) })}
            >
              {formulas.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Fragranza"
              className={`${SELECT_CLASS} max-sm:col-span-2 max-sm:row-start-2`}
              value={r.fragranceId}
              disabled={!f?.needsFragrance}
              onChange={(e) => set(i, { fragranceId: e.target.value })}
            >
              <option value="">
                {f?.needsFragrance ? "Scegli la fragranza…" : "Senza fragranza"}
              </option>
              {fragrances.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <Input
              aria-label="Pezzi"
              placeholder="Pezzi"
              inputMode="numeric"
              value={r.qty}
              onChange={(e) => set(i, { qty: e.target.value })}
              className="max-sm:row-start-3"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Togli riga"
              onClick={() => apply(rows.filter((_, j) => j !== i))}
              className="max-sm:col-start-2 max-sm:row-start-1"
            >
              <X aria-hidden />
            </Button>
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        className="self-start max-sm:h-11"
        onClick={() =>
          setRows([...rows, { productId: formulas[0]?.id ?? 0, fragranceId: "", qty: "" }])
        }
      >
        <Plus aria-hidden /> Aggiungi riga
      </Button>
    </div>
  );
}
```

`src/app/(cassa)/produzione/shopping-list-view.tsx` (componente server, usato anche dalla pagina stampabile):

```tsx
import { ExternalLink } from "lucide-react";
import type { ShoppingList } from "@/lib/materials";
import { formatEuro } from "@/lib/money";
import { formatAmount, formatPacks } from "./format";

/** Lista della spesa per fornitore. print: link scritti per intero (si leggono sul foglio). */
export function ShoppingListView({ list, print = false }: { list: ShoppingList; print?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      {list.errors.map((e) => (
        <p key={e} role="alert" className="rounded-md bg-ambra-chiara px-4 py-3 text-sm">
          {e}
        </p>
      ))}
      {list.groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {list.enough.length > 0
            ? "Hai già tutto quello che serve."
            : "Scrivi cosa vuoi produrre per vedere cosa comprare."}
        </p>
      ) : null}
      {list.groups.map((g) => (
        <section
          key={g.supplier ?? "-"}
          className="flex break-inside-avoid flex-col gap-2 rounded-lg border border-linea bg-card p-4"
        >
          <h3 className="flex justify-between font-semibold">
            <span>{g.supplier ?? "Senza fornitore"}</span>
            <span className="tabular-nums">{formatEuro(g.totalCents)}</span>
          </h3>
          <ul className="flex flex-col gap-2 text-sm">
            {g.rows.map((r) => (
              <li key={r.item.id} className="flex flex-col gap-0.5">
                <span className="flex justify-between gap-3">
                  <span className="font-medium">{r.item.name}</span>
                  <span className="tabular-nums">
                    {formatPacks(r)} · {formatEuro(r.costCents)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  mancano {formatAmount(r.missing, r.item.unit)} (servono{" "}
                  {formatAmount(r.need, r.item.unit)}, in giacenza{" "}
                  {formatAmount(r.stock, r.item.unit)})
                </span>
                {r.item.url ? (
                  print ? (
                    <span className="text-xs break-all">{r.item.url}</span>
                  ) : (
                    <a
                      href={r.item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-xs underline underline-offset-2"
                    >
                      pagina del prodotto <ExternalLink aria-hidden className="size-3" />
                    </a>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.groups.length > 0 ? (
        <p className="flex justify-between font-semibold">
          <span>Totale stimato</span>
          <span className="tabular-nums">{formatEuro(list.totalCents)}</span>
        </p>
      ) : null}
      {list.enough.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Già in casa:{" "}
          {list.enough
            .map((r) => `${r.item.name} (${formatAmount(r.need, r.item.unit)})`)
            .join(", ")}
        </p>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 10: Storico movimenti**

`src/app/(cassa)/produzione/movements-log.tsx`:

```tsx
import type { MovementReason, MovementRow } from "@/lib/materials-repo";
import { formatEventDateShort } from "@/lib/time";
import { formatAmount } from "./format";

const REASONS: Record<MovementReason, string> = {
  arrivo: "Arrivo",
  correzione: "Correzione",
  uso_altro: "Usato per altro",
  produzione: "Produzione",
  annullo_produzione: "Produzione annullata",
};

/** Ultimi 100 movimenti, in una sezione chiusa. */
export function MovementsLog({ rows }: { rows: MovementRow[] }) {
  return (
    <details className="rounded-lg border border-linea bg-card">
      <summary className="cursor-pointer px-4 py-3 font-semibold">
        Storico movimenti ({rows.length})
      </summary>
      <ul className="flex flex-col border-t border-linea text-sm">
        {rows.map((m) => (
          <li
            key={m.id}
            className="flex justify-between gap-3 border-b border-linea px-4 py-2.5 last:border-0"
          >
            <span>
              {m.item_name} · {REASONS[m.reason]}
              {m.note ? ` · ${m.note}` : ""}
              <span className="block text-xs text-muted-foreground">
                {formatEventDateShort(m.created_at.slice(0, 10))}
                {m.created_by_name ? ` · ${m.created_by_name}` : ""}
              </span>
            </span>
            <span className="tabular-nums">
              {m.delta > 0 ? "+" : ""}
              {formatAmount(m.delta, m.unit)}
            </span>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="px-4 py-2.5 text-muted-foreground">Nessun movimento.</li>
        ) : null}
      </ul>
    </details>
  );
}
```

- [ ] **Step 11: Pagina**

`src/app/(cassa)/produzione/page.tsx`:

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/lib/db/server";
import {
  decodePlan,
  encodePlan,
  needsFragrance,
  producibleTable,
  shoppingList,
} from "@/lib/materials";
import { getProductionData } from "@/lib/materials-repo";
import { Formulas } from "./formulas";
import { MaterialsList } from "./materials-list";
import { MovementsLog } from "./movements-log";
import { PlanForm } from "./plan-form";
import { ProducibleTable } from "./producible-table";
import { ProductionForm, RecentProductions } from "./production-form";
import { ShoppingListView } from "./shopping-list-view";

export const metadata: Metadata = { title: "Produzione" };

/** Formule e ordini materie prime: giacenze, pezzi realizzabili, produzione e lista della spesa. */
export default async function ProduzionePage({ searchParams }: PageProps<"/produzione">) {
  await connection();
  const data = await getProductionData(getDb());
  const { piano } = await searchParams;
  const plan = decodePlan(typeof piano === "string" ? piano : undefined);
  const formulas = data.products
    .filter((p) => data.recipe.some((l) => l.product_id === p.id))
    .map((p) => ({ ...p, needsFragrance: needsFragrance(p.id, data.recipe) }));
  const fragrances = data.items.filter((i) => i.category === "fragranza");
  const usedIds = [
    ...new Set([
      ...data.recipe.flatMap((l) => (l.item_id !== null ? [l.item_id] : [])),
      ...data.movements.filter((m) => m.production_id !== null).map((m) => m.item_id),
    ]),
  ];
  const list = shoppingList(plan, data.products, data.recipe, data.items);

  return (
    <Page>
      <PageHeader
        title="Formule e ordini materie prime"
        description="Giacenze delle materie prime, quanto puoi produrre e cosa comprare. Le quantità ricavate dalle formule sono arrotondate per eccesso al grammo, ml o pezzo."
      />
      <Section
        id="producibile"
        title="Quanto posso produrre"
        description="Con le giacenze di oggi."
      >
        <ProducibleTable rows={producibleTable(data.products, data.recipe, data.items)} />
      </Section>
      <Section
        id="produzione"
        title="Registra produzione"
        description="Scala dalle giacenze le materie prime usate."
      >
        <ProductionForm formulas={formulas} fragrances={fragrances} />
        <RecentProductions rows={data.productions} />
      </Section>
      <Section id="materie" title="Materie prime">
        <MaterialsList items={data.items} usedIds={usedIds} />
      </Section>
      <Section
        id="formule"
        title="Formule"
        description="Quantità per un pezzo. La fragranza si sceglie in produzione."
      >
        <Formulas products={data.products} recipe={data.recipe} items={data.items} />
      </Section>
      <Section
        id="piano"
        title="Piano e lista della spesa"
        actions={
          plan.length > 0 ? (
            <Link
              href={`/produzione/lista?piano=${encodePlan(plan)}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Stampa / salva PDF
            </Link>
          ) : null
        }
      >
        <PlanForm formulas={formulas} fragrances={fragrances} plan={plan} />
        <ShoppingListView list={list} />
      </Section>
      <MovementsLog rows={data.movements} />
    </Page>
  );
}
```

`usedIds` per l'eliminazione: la regola vera è sul server (`deleteCostItem`); qui serve solo a nascondere il pulsante. Le voci usate come fragranza in una produzione hanno movimenti con `production_id`, ma solo fra gli ultimi 100: il server resta l'unico controllo affidabile. Verifica che `buttonVariants` esista in `src/components/ui/button.tsx`; se no usa `<Button render={<Link …/>}>` come nel resto del progetto (cerca un esempio con `grep -rn "buttonVariants\|render={<Link" src`).

- [ ] **Step 12: Voce di menu**

In `src/components/layout/main-nav.tsx`, figli di Statistiche:

```ts
    children: [
      { href: "/statistiche", label: "Statistiche" },
      { href: "/margini", label: "Margini" },
      { href: "/produzione", label: "Produzione" },
    ] as NavChild[],
```

e aggiorna il commento in cima ("sotto Statistiche i margini e la produzione") e quello sopra la voce Statistiche.

- [ ] **Step 13: Prova manuale in locale**

Run: `npm run db:migrate:local && npm run typecheck`
Expected: migrazione 0025 applicata; typecheck pulito per `produzione/` (gli errori in `costi/` si sistemano nel Task 7).

---

### Task 6: Lista della spesa stampabile

**Files:**

- Create: `src/app/(cassa)/produzione/lista/page.tsx`
- Create: `src/app/(cassa)/produzione/lista/print-button.tsx`
- Modify: `src/components/layout/app-shell.tsx` (solo se il menu in basso del telefono o altri elementi non hanno già `print:hidden`)

**Interfaces:**

- Consumes: `getProductionData`, `decodePlan`, `shoppingList`, `ShoppingListView` (Task 3–5).

- [ ] **Step 1: Pulsante di stampa**

`src/app/(cassa)/produzione/lista/print-button.tsx`:

```tsx
"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Stampa o, da Safari, "Esporta come PDF". */
export function PrintButton() {
  return (
    <Button className="max-sm:h-11 print:hidden" onClick={() => window.print()}>
      <Printer aria-hidden /> Stampa / salva PDF
    </Button>
  );
}
```

- [ ] **Step 2: Pagina**

`src/app/(cassa)/produzione/lista/page.tsx`:

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { decodePlan, encodePlan, shoppingList } from "@/lib/materials";
import { getProductionData } from "@/lib/materials-repo";
import { ShoppingListView } from "../shopping-list-view";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Lista della spesa" };

export default async function ListaSpesaPage({ searchParams }: PageProps<"/produzione/lista">) {
  await connection();
  const { piano } = await searchParams;
  const plan = decodePlan(typeof piano === "string" ? piano : undefined);
  const data = await getProductionData(getDb());
  const list = shoppingList(plan, data.products, data.recipe, data.items);
  const names = new Map(data.products.map((p) => [p.id, p.name]));
  const frag = new Map(data.items.map((i) => [i.id, i.name]));
  const today = new Intl.DateTimeFormat("it-IT", {
    dateStyle: "long",
    timeZone: "Europe/Rome",
  }).format(new Date());

  return (
    <Page className="mx-auto max-w-3xl print:max-w-none">
      <PageHeader
        title="Lista della spesa"
        description={`Cerapersa · ${today}`}
        actions={<PrintButton />}
      />
      <section className="text-sm">
        <h2 className="font-semibold">Da produrre</h2>
        <ul className="list-inside list-disc">
          {plan
            .filter((l) => names.has(l.productId))
            .map((l, i) => (
              <li key={i}>
                {l.qty} × {names.get(l.productId)}
                {l.fragranceId ? ` · ${frag.get(l.fragranceId) ?? "?"}` : ""}
              </li>
            ))}
        </ul>
      </section>
      <ShoppingListView list={list} print />
      <Link
        href={`/produzione?piano=${encodePlan(plan)}#piano`}
        className="text-sm underline underline-offset-2 print:hidden"
      >
        Torna al piano
      </Link>
    </Page>
  );
}
```

- [ ] **Step 3: Nascondi il menu in stampa**

Run: `grep -n "print:hidden" src/components/layout/*.tsx`
L'intestazione ha già `print:hidden`; aggiungi `print:hidden` agli altri elementi fissi del guscio (barra di navigazione in basso sul telefono, righe delle voci figlie) se mancano.

- [ ] **Step 4: Prova**

Con `npm run dev` già avviato dall'utente su :3000 (non avviarne un secondo), apri `/produzione/lista?piano=<id formula>::5` e controlla l'anteprima di stampa del browser di prova: solo intestazione, piano, gruppi per fornitore, link per esteso; niente menu né pulsanti.

---

### Task 7: Costi diventa Margini (sola lettura per voci e formule)

**Files:**

- Move: `src/app/(cassa)/costi/` → `src/app/(cassa)/margini/` (`git mv`)
- Delete: `src/app/(cassa)/margini/cost-items.tsx`
- Modify: `src/app/(cassa)/margini/page.tsx`, `product-card.tsx`, `actions.ts`, `cost-settings.tsx` (solo import di `SELECT_CLASS` se lo usa)
- Modify: `next.config.ts`

**Interfaces:**

- Consumes: `parseCostProductHead`, `updateCostProductHead`, `deleteCostProduct(): Promise<boolean>`, `AnalyzedLine.key`/`warning` (Task 2); `SELECT_CLASS`, `TEXTAREA_CLASS` (Task 5).

- [ ] **Step 1: Sposta la cartella e il redirect**

Run: `git mv "src/app/(cassa)/costi" "src/app/(cassa)/margini" && git rm "src/app/(cassa)/margini/cost-items.tsx"`

Leggi in `node_modules/next/dist/docs/` la pagina sui `redirects` di `next.config`, poi in `next.config.ts`:

```ts
const nextConfig: NextConfig = {
  // La pagina Costi si chiama Margini (Step 42): i collegamenti salvati portano alla nuova
  async redirects() {
    return [{ source: "/costi", destination: "/margini", permanent: true }];
  },
  turbopack: {/* invariato */},
};
```

- [ ] **Step 2: Azioni di Margini**

`src/app/(cassa)/margini/actions.ts` tiene solo prodotto (testata) ed eliminazione e impostazioni:

```ts
"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { parseCostProductHead, parseCostSettingsInput } from "@/lib/costs";
import { deleteCostProduct, updateCostProductHead, updateCostSettings } from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";

export type CostResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: CostResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const validId = (id: unknown) => typeof id === "number" && Number.isInteger(id) && id > 0;

export interface CostProductForm {
  name: string;
  description: string;
  price: string;
}

/** Nome, descrizione e prezzo di vendita; le righe della formula si cambiano in Produzione. */
export async function saveCostProductAction(
  id: number,
  data: CostProductForm,
): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Prodotto non valido." };
  const parsed = parseCostProductHead(data);
  if (!parsed.ok) return parsed;
  await updateCostProductHead(getDb(), id, parsed.value, me.id);
  refresh();
  return { ok: true };
}

export async function deleteCostProductAction(id: number): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Prodotto non valido." };
  if (!(await deleteCostProduct(getDb(), id))) {
    return {
      ok: false,
      error: "Il prodotto è usato da una produzione registrata: non si può eliminare.",
    };
  }
  refresh();
  return { ok: true };
}

export async function saveCostSettingsAction(data: Record<string, string>): Promise<CostResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  const parsed = parseCostSettingsInput(data);
  if (!parsed.ok) return parsed;
  await updateCostSettings(getDb(), parsed.value, me.id);
  refresh();
  return { ok: true };
}
```

- [ ] **Step 3: Scheda prodotto**

In `src/app/(cassa)/margini/product-card.tsx`:

- Rimuovi `NewProduct` e, in `ProductForm`, tutto ciò che riguarda `lines`, `free`, `newItem` e la sezione "Ricetta"; il modulo ha solo nome, descrizione, prezzo e "Elimina prodotto" (con conferma; mostra l'errore restituito se ci sono produzioni). `ProductForm` non riceve più `items`.
- Nell'elenco delle righe della scheda usa `key={l.key}` e, se `l.warning`, mostra sotto la riga `<span className="text-xs text-ambra">{l.warning}</span>`.
- Sotto le righe aggiungi `<Link href="/produzione#formule" className="text-xs underline underline-offset-2">Modifica la formula in Produzione</Link>`.
- `SELECT_CLASS` e `TEXTAREA_CLASS` arrivano da `@/components/ui/field-classes` (togli le costanti locali e l'export).
- `ProductCard` non riceve più `items`.

- [ ] **Step 4: Pagina Margini**

`src/app/(cassa)/margini/page.tsx`:

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { analyzeProduct } from "@/lib/costs";
import { getCostData } from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";
import { CostSettingsForm } from "./cost-settings";
import { ProductCard } from "./product-card";

export const metadata: Metadata = { title: "Margini" };

/**
 * Margini per tipo di prodotto: costo di un pezzo, guadagno e prezzo consigliato. Materie prime e
 * formule si gestiscono in Produzione; per la fragranza si usa la media delle fragranze.
 */
export default async function MarginiPage() {
  await connection();
  const { items, products, recipe, settings } = await getCostData(getDb());
  const analyses = products.map((p) => analyzeProduct(p, recipe, items, settings));

  return (
    <Page>
      <PageHeader
        title="Margini"
        description={
          <>
            Costo di produzione di un pezzo, guadagno e margine sul prezzo di vendita. Importi IVA
            inclusa; spedizioni dei fornitori, etichette e commissioni escluse. Materie prime,
            prezzi d'acquisto e formule si cambiano in{" "}
            <Link href="/produzione" className="underline underline-offset-2">
              Produzione
            </Link>
            ; i prezzi del negozio non vengono toccati.
          </>
        }
      />
      <section aria-label="Prodotti" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {analyses.map((a) => (
          <ProductCard
            key={a.product.id}
            analysis={a}
            margins={{ target: settings.target_margin_pct, promo: settings.promo_margin_pct }}
            regime={settings.regime}
          />
        ))}
      </section>
      <CostSettingsForm settings={settings} />
    </Page>
  );
}
```

- [ ] **Step 5: Cerca riferimenti rimasti**

Run: `grep -rn "/costi\|costi/\|CostItems\|NewProduct\|parseCostProductInput\|updateCostProduct\b" src scripts`
Expected: nessun risultato (tranne il redirect in `next.config.ts`).

- [ ] **Step 6: Typecheck e test**

Run: `npm run typecheck && npm test`
Expected: PASS.

---

### Task 8: Importazione dei costi con le categorie

**Files:**

- Modify: `scripts/import-costs.mjs`

- [ ] **Step 1: Aggiungi la categoria**

In `scripts/import-costs.mjs`, vicino a `ITEM_NAMES`:

```js
// Categorie delle voci del JSON: stessa tabella della migrazione 0025
const ITEM_CATEGORIES = {
  cera_soia_sp50: "cera",
  fragranza: "fragranza",
  alcool_96: "alcool",
  acqua_demineralizzata: "acqua",
  bicchiere_30cl: "bicchiere",
  stoppino_e_adesivo: "stoppino",
  tubo_cartone_candela: "tubo",
  bottiglia_spray_250ml: "contenitore_spray",
  palo_santo_stick: "palo_santo",
};
```

In `toItem` aggiungi `category: ITEM_CATEGORIES[code] ?? "altro"`; nell'`INSERT INTO cost_items` aggiungi la colonna `category` e il valore `i.category`. Le righe di ricetta che puntano alla voce `fragranza` diventano righe di categoria:

```js
        l.item === "fragranza"
          ? `INSERT INTO cost_recipe_lines (product_id, category, qty) ` +
            `SELECT p.id, 'fragranza', ${sql(l.qty)} FROM cost_products p WHERE p.code = ${sql(p.code)};`
          : `INSERT INTO cost_recipe_lines (product_id, item_id, qty) ` +
            `SELECT p.id, i.id, ${sql(l.qty)} FROM cost_products p, cost_items i ` +
            `WHERE p.code = ${sql(p.code)} AND i.code = ${sql(l.item)};`,
```

- [ ] **Step 2: Prova sul database locale**

Run: `npm run costs:import -- --local`
Expected: nessun errore; le voci già presenti non vengono sovrascritte (`ON CONFLICT DO NOTHING`). Non eseguirlo sul database remoto: lo decide Andrea.

---

### Task 9: Verifiche, documentazione, commit

**Files:**

- Modify: `TODO.md`, `STORICO.md`, `AGENTS.md`/memoria solo se serve

- [ ] **Step 1: Controlli completi**

Run: `npm run lint && npm run typecheck && npm test && npm run build && npm run cf:size`
Expected: tutto pulito; annota la dimensione compressa del Worker.

- [ ] **Step 2: Prova a mano in locale (utente temporaneo)**

Con il server di Andrea su :3000: crea un utente temporaneo con `npm run user:password` (vedi lo script), entra, e in `/produzione`:

1. aggiungi due fragranze di esempio (g), cera, bicchieri, tubi con giacenza iniziale;
2. controlla "Quanto posso produrre" e la voce limitante;
3. registra una produzione con fragranza insufficiente → avviso → "Registra comunque" → giacenza rossa;
4. annulla la produzione (doppio clic) → giacenze tornate una volta sola;
5. arrivo "2,5" confezioni, correzione a 0;
6. piano con due righe → lista per fornitore → "Stampa / salva PDF" → anteprima di stampa;
7. `/costi` porta a `/margini`; la riga fragranza mostra "Fragranze (media di 2)".
   Screenshot a 390 e 1440 px di `/produzione`, `/produzione/lista` e `/margini`. Alla fine elimina l'utente temporaneo e i dati di prova (solo quelli creati ora).

- [ ] **Step 3: Documentazione**

- `TODO.md`: nelle "Decisioni in vigore" il menu diventa "Statistiche → Margini e Produzione" e si aggiunge una voce **Produzione** (materie prime in `cost_items` con `category` e `stock_qty`; ogni variazione di giacenza in `material_movements`; quantità dalle formule per eccesso, pezzi per difetto; nessuna scrittura su WooCommerce). Spunta le voci dello Step 42, poi sposta lo step in `STORICO.md` con le verifiche fatte (come gli altri step).
- Aggiorna i riferimenti "Costi" nel testo di TODO dove indicano la pagina attuale.

- [ ] **Step 4: Commit e push**

```bash
git add -A
git status   # controlla che non ci siano costi-produzione.json né file di prova
git commit -m "Step 42: Formule e ordini materie prime; Costi diventa Margini

Worker: <valore di cf:size> MiB compressi

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

**NON pushare**: Andrea prova prima in locale (richiesta del 2026-12-09). Push e migrazione remota solo dopo il suo via.

Dopo il push la migrazione va applicata a D1 remoto (`npm run db:migrate:remote`): chiedi ad Andrea prima di farlo, è il database di produzione.

---

## Aggiunta (richiesta di Andrea): giacenze sempre modificabili a mano

Oltre a "Correggi" (giacenza contata), ogni materia prima ha **"Usato per altro"**: quantità da togliere (nell'unità della voce) con nota facoltativa; movimento `uso_altro` con delta negativo.

- `materials.ts`: `parseUseInput(data: { amount: unknown; note: unknown }): Parsed<{ amount: number; note: string | null }>` (quantità positiva, virgola ammessa). Test: `"200"` → 200, `"0"` rifiutato.
- `materials-repo.ts`: `recordUse(db, itemId, amount, note, by): Promise<boolean>` — come `recordArrival` ma `reason = 'uso_altro'` e `delta = -round3(amount)`; la giacenza può andare sotto zero. Test: Cera 1000 − 200 → 800, movimento `uso_altro` −200.
- `actions.ts`: `useAction(itemId, { amount, note })`.
- `materials-list.tsx`: pulsante "Usato per altro" accanto ad "Arrivato" e "Correggi", modulo come `CountForm` con campo "Quantità usata ({unità})"; toast "Giacenza aggiornata".
