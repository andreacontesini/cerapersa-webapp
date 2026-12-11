# Magazzino, Produzione candele e spray, Lista della spesa: piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Obiettivo:** un magazzino unico senza prezzi che alimenta Produzione candele, Produzione spray e una Lista della spesa con una produzione unica. Ogni riga della produzione si segna "Prodotta" e scala il magazzino, oppure si blocca se manca materia.

**Architettura:**

- La migrazione 0027 crea quattro tabelle nuove (`stock_items`, `stock_movements`, `stock_formula_lines`, `stock_plan`) e ci copia fragranze, voci, formule e piano di oggi.
- La logica è divisa in tre parti:
  - **pura**: `src/lib/stock.ts` per tipi, letture e formattazione; `src/lib/stock-production.ts` per fabbisogno, cosa si può fare e lista;
  - **D1**: `src/lib/stock-repo.ts`;
  - **pagine**: Magazzino, `/produzione/candele`, `/produzione/spray`, `/lista-spesa` e la sua versione da stampare.
- Il codice dello Step 43 (Margini, Fragranze, Produzione con piano, costi) si toglie. Le sue tabelle restano su D1.

**Tecnologie:** Next.js (versione del progetto: leggere `node_modules/next/dist/docs/` prima di usare API nuove), App Router con server actions e `refresh()` da `next/cache`, Cloudflare D1 via OpenNext, zod, Vitest con `createTestDb` (node:sqlite), Tailwind, `sonner` per i toast.

**Spec:** [docs/superpowers/specs/2026-12-11-magazzino-produzione-design.md](../specs/2026-12-11-magazzino-produzione-design.md)

## Global Constraints

- Lingua dell'interfaccia: italiano; quantità con la virgola decimale ("12,5").
- **Niente prezzi** nel magazzino né in produzione.
- **Unità**: solo `g`, `ml`, `pz`.
- **Categorie**: `ingredienti`, `accessori`, `fragranze` (etichette Ingredienti, Accessori, Fragranze); ordine nelle pagine: Ingredienti, Accessori, Fragranze (magazzino) e Fragranze, Ingredienti, Accessori (da comprare).
- **Uso**: `candele`, `spray`, `entrambi` ("Candele e spray").
- **Tipi di produzione**: `candela`, `spray`, con una formula per tipo; il palo santo esce da produzione e magazzino.
- **Quantità**:
  - fabbisogno per eccesso all'unità intera sul totale di ogni materia, ignorando i resti della virgola mobile;
  - pezzi possibili per difetto;
  - pezzi da 1 a 9999.
- **"Prodotta"**:
  - si segna riga per riga;
  - se manca materia **blocca** e non scala nulla;
  - scala una volta sola anche con due richieste ravvicinate.
- **Giacenza**: in sola lettura; "Arrivati" aggiunge (> 0); "Correggi" scrive la giacenza vera (≥ 0).
- **Menu**: la sezione "Statistiche" diventa "Magazzino e dati", con sotto Statistiche, Magazzino, Produzione candele, Produzione spray, Lista della spesa.
- **Rimandi permanenti**: `/margini` e `/costi` → `/statistiche`, `/fragranze` → `/magazzino`, `/produzione` → `/produzione/candele`, `/produzione/lista` → `/lista-spesa/stampa`.
- **Interfaccia** (memoria del progetto):
  - bottoni outline sulle superfici colorate;
  - sul telefono i bottoni sotto il testo e alti 40–44 px (`max-sm:h-10` / `max-sm:h-11`);
  - campi a 16 px (il componente `Input` lo fa già).
- **Dati e controlli**:
  - dati economici veri fuori dal repository pubblico: nei test solo numeri di esempio;
  - `npm run cf:size` a fine lavoro: worker sotto i 3 MiB.

## Review Focus

1. **Giacenza esatta col decimale della formula**: 6 candele × 16,4 g = 98,39999… g e giacenza 98,4 g. "Prodotta" deve passare, non bloccare. Test nella Task 3 (`needsFor`/`shortages`) e nella Task 4 (`markProduced`).
2. **Fragranza che cambia uso dopo essere entrata nella produzione** (da "candele" a "spray"): la Lista della spesa mostra l'errore e "Prodotta" si blocca con un messaggio, senza rompere la pagina. Test nella Task 3 e nella Task 4.
3. **Formula senza riga Fragranza** (o vuota): il calcolatore dice di completarla, "Cosa puoi realizzare" è vuoto e "Aggiungi" viene rifiutato sul server. Test nella Task 3 e nella Task 4.
4. **Nome uguale fra una fragranza e una voce non fragranza** (senza distinguere maiuscole): `stock_items.name` è UNIQUE NOCASE e la migrazione online fallirebbe. Prima della migrazione online c'è un controllo in sola lettura (Task 9); il repository rifiuta i doppioni (test nella Task 4).
5. **Numeri scritti a mano**: "Arrivati" accetta "12,5" e rifiuta "0" e "-3"; "Correggi" accetta "0"; "Pezzi" rifiuta "1,5" e "10000". Test nella Task 2.

## Mappa dei file

| File                                                                                                         | Ruolo                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `migrations/0027_stock.sql`                                                                                  | Tabelle nuove e copia dei dati                                                                                                                                                                                                                                                                                                    |
| `src/lib/db/migration-0027.test.ts`                                                                          | Test della migrazione su dati con la forma di quelli online                                                                                                                                                                                                                                                                       |
| `src/lib/stock.ts` (+ test)                                                                                  | Costanti, tipi, letture e formattazione                                                                                                                                                                                                                                                                                           |
| `src/lib/stock-production.ts` (+ test)                                                                       | Formula, fabbisogno, materie che mancano, cosa puoi realizzare, lista della spesa                                                                                                                                                                                                                                                 |
| `src/lib/stock-repo.ts` (+ test)                                                                             | Letture e scritture su D1, compreso "Prodotta"                                                                                                                                                                                                                                                                                    |
| `src/app/(cassa)/magazzino/{page,actions,stock-list}.tsx/ts`                                                 | Pagina Magazzino                                                                                                                                                                                                                                                                                                                  |
| `src/app/(cassa)/produzione/{actions.ts,production-page.tsx,calculator.tsx,can-make.tsx,formula-editor.tsx}` | Pagina di produzione condivisa                                                                                                                                                                                                                                                                                                    |
| `src/app/(cassa)/produzione/{candele,spray}/page.tsx`                                                        | Le due pagine                                                                                                                                                                                                                                                                                                                     |
| `src/app/(cassa)/lista-spesa/{page.tsx,plan-list.tsx,shopping-view.tsx}`                                     | Lista della spesa                                                                                                                                                                                                                                                                                                                 |
| `src/app/(cassa)/lista-spesa/stampa/{page.tsx,print-button.tsx}`                                             | Versione da stampare                                                                                                                                                                                                                                                                                                              |
| `src/components/layout/main-nav.tsx`, `next.config.ts`                                                       | Menu e rimandi                                                                                                                                                                                                                                                                                                                    |
| Da togliere                                                                                                  | `src/app/(cassa)/{margini,fragranze}`; i file attuali di `src/app/(cassa)/produzione`; `src/lib/{costs,costs-repo,material-categories,product-kinds,fragrances,fragrances-repo,production-plan,production-plan-repo,production-repo}.ts` con i loro test; `scripts/import-costs.mjs` e lo script `costs:import` in `package.json` |

---

### Task 1: Migrazione 0027

**Files:**

- Create: `migrations/0027_stock.sql`
- Test: `src/lib/db/migration-0027.test.ts`

**Interfaces:**

- Produces:
  - tabelle `stock_items`, `stock_movements`, `stock_formula_lines`, `stock_plan` con le colonne qui sotto;
  - ogni database di test (dopo 0027) contiene le formule copiate dalle tabelle vecchie: vuote in un database nuovo.

- [ ] **Step 1: Scrivi il test**

```ts
import { describe, expect, it } from "vitest";
import { createTestDb } from "./sqlite-test";

// Migrazione 0027: magazzino unico, formule per candele e spray, produzione unica.
// Valori di esempio, non i dati veri.
function seeded() {
  const db = createTestDb({ before: "0027" });
  const r = db.raw;
  const item = r.prepare(
    `INSERT INTO cost_items (code, name, category, unit, pack_qty, pack_price_cents, note, updated_at)
     VALUES (?, ?, ?, ?, 1000, 1000, ?, '2026-01-01')`,
  );
  item.run("cera_soia_sp50", "Cera di soia SP50", "altro", "g", "5 kg a 40 €");
  item.run("alcool_96", "Alcool 96°", "altro", "ml", null);
  item.run("bicchiere_30cl", "Bicchiere 30 cl", "packaging", "pz", null);
  item.run("palo_santo_stick", "Palo santo (stick)", "altro", "stick", null);
  item.run(null, "Adesivi stoppini", "accessori", "pz", null);
  const id = (code: string) =>
    (r.prepare("SELECT id FROM cost_items WHERE code = ?").get(code) as { id: number }).id;
  const fragranza = id("fragranza"); // creata dalla 0026
  r.exec(
    `INSERT INTO cost_products (code, name, sale_price_cents, kind, sort, updated_at) VALUES
       ('candela', 'Candela', 2400, 'candela', 0, 'x'),
       ('spray', 'Spray ambiente', 1400, 'spray', 1, 'x'),
       ('palo_santo', 'Palo santo', 500, 'altro', 2, 'x');`,
  );
  const prod = (code: string) =>
    (r.prepare("SELECT id FROM cost_products WHERE code = ?").get(code) as { id: number }).id;
  const line = r.prepare(
    "INSERT INTO cost_recipe_lines (product_id, item_id, qty) VALUES (?, ?, ?)",
  );
  line.run(prod("candela"), id("cera_soia_sp50"), 182.26);
  line.run(prod("candela"), fragranza, 16.4);
  line.run(prod("candela"), id("bicchiere_30cl"), 1);
  line.run(prod("spray"), fragranza, 23);
  line.run(prod("spray"), id("alcool_96"), 152);
  line.run(prod("palo_santo"), id("palo_santo_stick"), 3);
  const frag = r.prepare(
    `INSERT INTO fragrances (name, original_name, supplier, url, uses, stock_g, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'x')`,
  );
  frag.run(
    "Ambra",
    "Ambre Gris",
    "Fornitore A",
    "https://esempio.it/a",
    "candele",
    8,
    "Famiglia: Ambrato · Prezzo da inserire",
  );
  frag.run(
    "Caffè",
    "Caffè",
    "Fornitore B",
    null,
    "candele",
    0,
    "Famiglia: Gourmand · Prezzo: 6,48 € per 50 g",
  );
  frag.run("Mare", null, null, null, "spray", 70, null);
  const ambra = (
    r.prepare("SELECT id FROM fragrances WHERE name = 'Ambra'").get() as { id: number }
  ).id;
  r.exec(
    `INSERT INTO production_plan (product_id, fragrance_id, qty, created_at, updated_at) VALUES
       (${prod("candela")}, ${ambra}, 6, 'x', 'x'),
       (${prod("palo_santo")}, NULL, 2, 'x', 'x');`,
  );
  db.migrateRest();
  return db;
}

describe("migrazione 0027 (magazzino)", () => {
  it("copia fragranze e voci senza prezzi né palo santo", () => {
    const db = seeded();
    expect(
      db.raw
        .prepare(
          "SELECT name, category, unit, uses, stock_qty, original_name, note FROM stock_items ORDER BY category, name",
        )
        .all(),
    ).toEqual([
      {
        name: "Adesivi stoppini",
        category: "accessori",
        unit: "pz",
        uses: "entrambi",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
      {
        name: "Bicchiere 30 cl",
        category: "accessori",
        unit: "pz",
        uses: "candele",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
      {
        name: "Ambra",
        category: "fragranze",
        unit: "g",
        uses: "candele",
        stock_qty: 8,
        original_name: "Ambre Gris",
        note: "Famiglia: Ambrato",
      },
      {
        name: "Caffè",
        category: "fragranze",
        unit: "g",
        uses: "candele",
        stock_qty: 0,
        original_name: "Caffè",
        note: "Famiglia: Gourmand",
      },
      {
        name: "Mare",
        category: "fragranze",
        unit: "g",
        uses: "spray",
        stock_qty: 70,
        original_name: null,
        note: null,
      },
      {
        name: "Alcool 96°",
        category: "ingredienti",
        unit: "ml",
        uses: "spray",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
      {
        name: "Cera di soia SP50",
        category: "ingredienti",
        unit: "g",
        uses: "candele",
        stock_qty: 0,
        original_name: null,
        note: null,
      },
    ]);
  });

  it("copia le formule di candela e spray con il posto fragranza", () => {
    const db = seeded();
    expect(
      db.raw
        .prepare(
          `SELECT f.kind, s.name, f.qty FROM stock_formula_lines f
           LEFT JOIN stock_items s ON s.id = f.item_id ORDER BY f.kind, f.qty`,
        )
        .all(),
    ).toEqual([
      { kind: "candela", name: "Bicchiere 30 cl", qty: 1 },
      { kind: "candela", name: null, qty: 16.4 },
      { kind: "candela", name: "Cera di soia SP50", qty: 182.26 },
      { kind: "spray", name: null, qty: 23 },
      { kind: "spray", name: "Alcool 96°", qty: 152 },
    ]);
  });

  it("copia il piano senza palo santo", () => {
    const db = seeded();
    expect(
      db.raw
        .prepare(
          "SELECT p.kind, s.name, p.qty FROM stock_plan p JOIN stock_items s ON s.id = p.fragrance_id",
        )
        .all(),
    ).toEqual([{ kind: "candela", name: "Ambra", qty: 6 }]);
  });

  it("vincoli: nomi senza maiuscole doppi, giacenza non negativa, una sola fragranza per formula", () => {
    const db = seeded();
    const add = (name: string, stock = 0) =>
      db.raw
        .prepare(
          "INSERT INTO stock_items (name, category, unit, stock_qty, updated_at) VALUES (?, 'accessori', 'pz', ?, 'x')",
        )
        .run(name, stock);
    expect(() => add("ambra")).toThrow();
    expect(() => add("Nuovo", -1)).toThrow();
    expect(() =>
      db.raw.exec(
        "INSERT INTO stock_formula_lines (kind, item_id, qty) VALUES ('candela', NULL, 5)",
      ),
    ).toThrow();
  });

  it("database nuovo: tabelle vuote", () => {
    const db = createTestDb();
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM stock_items").get()).toEqual({ n: 0 });
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM stock_formula_lines").get()).toEqual({ n: 0 });
  });
});
```

Nota: se `cost_products` o `production_plan` hanno altre colonne obbligatorie (controlla `migrations/0025_materials.sql`, `migrations/0026_fragrances_plan.sql` e le precedenti di `cost_products`), aggiungile agli INSERT del test con valori di esempio. Non cambiare le aspettative.

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/db/migration-0027.test.ts`
Expected: FAIL ("Migrazione 0027 non trovata").

- [ ] **Step 3: Scrivi `migrations/0027_stock.sql`**

```sql
-- Step 44: magazzino unico senza prezzi, una formula per candele e una per spray, produzione unica.
-- Le tabelle degli Step 42-43 (cost_*, fragrances, production_plan, productions,
-- material_movements) restano su D1 ma l'app non le usa più.

CREATE TABLE stock_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('ingredienti', 'accessori', 'fragranze')),
  unit TEXT NOT NULL CHECK (unit IN ('g', 'ml', 'pz')),
  uses TEXT NOT NULL DEFAULT 'entrambi' CHECK (uses IN ('candele', 'spray', 'entrambi')),
  stock_qty REAL NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  original_name TEXT,
  supplier TEXT,
  url TEXT,
  note TEXT,
  updated_at TEXT NOT NULL,
  updated_by INTEGER
);

CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES stock_items (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('arrivo', 'correzione', 'produzione')),
  delta REAL NOT NULL,
  stock_after REAL NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  created_by INTEGER
);
CREATE INDEX stock_movements_item ON stock_movements (item_id, id);

-- Una formula per tipo: item_id NULL è il posto della fragranza (scelta nel calcolatore).
CREATE TABLE stock_formula_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('candela', 'spray')),
  item_id INTEGER REFERENCES stock_items (id) ON DELETE RESTRICT,
  qty REAL NOT NULL CHECK (qty > 0),
  UNIQUE (kind, item_id)
);
CREATE UNIQUE INDEX stock_formula_one_fragrance ON stock_formula_lines (kind) WHERE item_id IS NULL;

CREATE TABLE stock_plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('candela', 'spray')),
  fragrance_id INTEGER NOT NULL REFERENCES stock_items (id) ON DELETE CASCADE,
  qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 9999),
  created_at TEXT NOT NULL,
  created_by INTEGER,
  updated_at TEXT NOT NULL,
  updated_by INTEGER,
  UNIQUE (kind, fragrance_id)
);

-- Fragranze dall'archivio dello Step 43. Dalla nota si tolgono i prezzi (niente prezzi dallo Step 44):
-- "Prezzo: …" è sempre l'ultima parte (la 0026 lo aggiungeva in fondo), "Prezzo da inserire" ovunque.
INSERT INTO stock_items (name, category, unit, uses, stock_qty, original_name, supplier, url, note,
  updated_at, updated_by)
SELECT name, 'fragranze', 'g', uses, MAX(stock_g, 0), NULLIF(trim(original_name), ''), supplier, url,
  NULLIF(trim(replace(replace(replace(
    CASE WHEN instr(note, 'Prezzo: ') > 0 THEN substr(note, 1, instr(note, 'Prezzo: ') - 1) ELSE note END,
    'Prezzo da inserire', ''), ' ·  · ', ' · '), ' ·  · ', ' · '), ' ·'), ''),
  updated_at, updated_by
FROM fragrances;

-- Le altre voci, tranne gli stick di palo santo: giacenza da zero, nessuna nota (erano note sui prezzi).
-- Uso ricavato dalle formule: solo candela → candele, solo spray → spray, altrimenti entrambi.
INSERT INTO stock_items (name, category, unit, uses, stock_qty, updated_at)
SELECT i.name,
  CASE WHEN i.code IN ('cera_soia_sp50', 'alcool_96', 'acqua_demineralizzata') THEN 'ingredienti'
    ELSE 'accessori' END,
  CASE WHEN i.unit = 'stick' THEN 'pz' ELSE i.unit END,
  CASE
    WHEN EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                 WHERE l.item_id = i.id AND p.kind = 'candela')
     AND NOT EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                     WHERE l.item_id = i.id AND p.kind = 'spray') THEN 'candele'
    WHEN EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                 WHERE l.item_id = i.id AND p.kind = 'spray')
     AND NOT EXISTS (SELECT 1 FROM cost_recipe_lines l JOIN cost_products p ON p.id = l.product_id
                     WHERE l.item_id = i.id AND p.kind = 'candela') THEN 'spray'
    ELSE 'entrambi' END,
  0, i.updated_at
FROM cost_items i
WHERE i.category <> 'fragranza' AND (i.code IS NULL OR i.code <> 'palo_santo_stick');

-- Formule: il primo prodotto (per ordine) di tipo candela e di tipo spray. La riga sulla voce
-- Fragranza (o una riga generica) diventa il posto fragranza; le altre puntano alla voce copiata.
INSERT INTO stock_formula_lines (kind, item_id, qty)
SELECT p.kind,
  CASE WHEN l.item_id IS NULL OR ci.category = 'fragranza' THEN NULL
    ELSE (SELECT s.id FROM stock_items s WHERE s.name = ci.name AND s.category <> 'fragranze') END,
  l.qty
FROM cost_recipe_lines l
JOIN cost_products p ON p.id = l.product_id
LEFT JOIN cost_items ci ON ci.id = l.item_id
WHERE p.kind IN ('candela', 'spray')
  AND p.id = (SELECT p2.id FROM cost_products p2 WHERE p2.kind = p.kind ORDER BY p2.sort, p2.id LIMIT 1)
  AND (l.item_id IS NULL OR ci.category = 'fragranza'
       OR EXISTS (SELECT 1 FROM stock_items s WHERE s.name = ci.name AND s.category <> 'fragranze'));

-- Produzione: le righe di candele e spray con una fragranza.
INSERT INTO stock_plan (kind, fragrance_id, qty, created_at, updated_at)
SELECT p.kind, s.id, MIN(SUM(pp.qty), 9999), MIN(pp.created_at), MAX(pp.updated_at)
FROM production_plan pp
JOIN cost_products p ON p.id = pp.product_id
JOIN fragrances f ON f.id = pp.fragrance_id
JOIN stock_items s ON s.name = f.name AND s.category = 'fragranze'
WHERE p.kind IN ('candela', 'spray')
GROUP BY p.kind, s.id;
```

- [ ] **Step 4: Lancia i test della migrazione e quelli vecchi**

Run: `npx vitest run src/lib/db/`
Expected: PASS (compresi i test di 0025 e 0026).

- [ ] **Step 5: Applica in locale e controlla**

Run: `npm run db:migrate:local && npx wrangler d1 execute DB --local --command "SELECT category, COUNT(*) n, SUM(stock_qty) s FROM stock_items GROUP BY category; SELECT kind, COUNT(*) FROM stock_formula_lines GROUP BY kind"`
Expected:

- 45 fragranze locali con le giacenze dell'archivio;
- tutte le voci locali non fragranza tranne gli stick di palo santo, divise fra ingredienti e accessori;
- 5 righe di formula candela e 4 spray.

Il server di sviluppo di Andrea (porta 3000) da qui in poi può mostrare errori nelle pagine vecchie: è previsto fino alla Task 5.

- [ ] **Step 6: Commit**

```bash
npx prettier --write src/lib/db/migration-0027.test.ts && npx vitest run src/lib/db/ >/dev/null && git add migrations/0027_stock.sql src/lib/db/migration-0027.test.ts && git commit -m "Step 44: migrazione 0027 (magazzino, formule, produzione)"
```

---

### Task 2: Tipi, letture e formattazione del magazzino

**Files:**

- Create: `src/lib/stock.ts`
- Test: `src/lib/stock.test.ts`

**Interfaces:**

- Produces (tutte esportate da `src/lib/stock.ts`):
  - **Costanti e tipi**:
    - `STOCK_CATEGORIES`, `StockCategory`, `CATEGORY_LABELS`;
    - `STOCK_UNITS`, `StockUnit`;
    - `STOCK_USES`, `StockUse`, `USE_LABELS`;
    - `PRODUCTION_KINDS`, `ProductionKind`, `isProductionKind`, `KIND_TITLES` (`{ candela: "Candele", spray: "Spray" }`).
  - **Uso e testi**:
    - `fitsKind(uses: StockUse, kind: ProductionKind): boolean`;
    - `useOf(kind: ProductionKind): "candele" | "spray"`;
    - `piecesLabel(kind, n): string` ("1 candela", "12 candele", "3 spray").
  - **Righe**:
    - `interface StockItem { id; name; category: StockCategory; unit: StockUnit; uses: StockUse; stock_qty: number; original_name; supplier; url; note: string | null; updated_at: string; updated_by: number | null }`;
    - `interface FormulaLine { id: number; kind: ProductionKind; item_id: number | null; qty: number }`;
    - `interface PlanRow { id: number; kind: ProductionKind; fragrance_id: number; qty: number }`.
  - **Risultato delle letture**: `type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }`.
  - **Quantità e pezzi**:
    - `MAX_PIECES = 9999`;
    - `parseQty(text: unknown): number | null` (> 0);
    - `parseStock(text: unknown): number | null` (≥ 0);
    - `parsePieces(text: unknown): number | null`.
  - **Formattazione**:
    - `qtyToInput(n: number): string`;
    - `formatQty(n: number): string`;
    - `formatAmount(n: number, unit: StockUnit): string`.
  - **Moduli**:
    - `interface StockItemInput { name; category; unit; uses; originalName; supplier; url; note }`, con `parseStockItemInput(data: Record<string, unknown>): Parsed<StockItemInput>`;
    - `interface FormulaInput { fragranceQty: number; lines: { itemId: number; qty: number }[] }`, con `parseFormulaInput(data: { fragranceQty: unknown; lines: { itemId: unknown; qty: unknown }[] }): Parsed<FormulaInput>`.

- [ ] **Step 1: Scrivi i test**

```ts
import { describe, expect, it } from "vitest";
import {
  fitsKind,
  formatAmount,
  parseFormulaInput,
  parsePieces,
  parseQty,
  parseStock,
  parseStockItemInput,
  piecesLabel,
  qtyToInput,
} from "./stock";

describe("magazzino: letture e testi", () => {
  it("quantità, giacenza e pezzi scritti a mano", () => {
    expect(parseQty("12,5")).toBe(12.5);
    expect(parseQty(" 3 ")).toBe(3);
    expect(parseQty("0")).toBeNull();
    expect(parseQty("-3")).toBeNull();
    expect(parseQty("1,2345")).toBeNull();
    expect(parseQty(undefined)).toBeNull();
    expect(parseStock("0")).toBe(0);
    expect(parseStock("240,125")).toBe(240.125);
    expect(parseStock("abc")).toBeNull();
    expect(parsePieces("6")).toBe(6);
    expect(parsePieces("1,5")).toBeNull();
    expect(parsePieces("0")).toBeNull();
    expect(parsePieces("10000")).toBeNull();
    expect(parsePieces(9999)).toBe(9999);
  });

  it("testi e formati", () => {
    expect(qtyToInput(182.26)).toBe("182,26");
    expect(formatAmount(1094, "g")).toBe("1094 g");
    expect(formatAmount(12.5, "ml")).toBe("12,5 ml");
    expect(piecesLabel("candela", 1)).toBe("1 candela");
    expect(piecesLabel("candela", 12)).toBe("12 candele");
    expect(piecesLabel("spray", 3)).toBe("3 spray");
  });

  it("uso per tipo di produzione", () => {
    expect(fitsKind("candele", "candela")).toBe(true);
    expect(fitsKind("candele", "spray")).toBe(false);
    expect(fitsKind("spray", "spray")).toBe(true);
    expect(fitsKind("entrambi", "candela")).toBe(true);
  });

  it("modulo dell'elemento: fornitore e link solo per le fragranze", () => {
    const base = {
      name: " Ambra ",
      category: "fragranze",
      unit: "g",
      uses: "candele",
      originalName: "Ambre Gris",
      supplier: "Fornitore",
      url: "https://esempio.it/a",
      note: " ",
    };
    expect(parseStockItemInput(base)).toEqual({
      ok: true,
      value: {
        name: "Ambra",
        category: "fragranze",
        unit: "g",
        uses: "candele",
        originalName: "Ambre Gris",
        supplier: "Fornitore",
        url: "https://esempio.it/a",
        note: null,
      },
    });
    expect(parseStockItemInput({ ...base, category: "accessori", unit: "pz" })).toMatchObject({
      ok: true,
      value: { originalName: null, supplier: null, url: null },
    });
    expect(parseStockItemInput({ ...base, unit: "kg" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, category: "packaging" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, uses: "tutto" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, url: "esempio.it" }).ok).toBe(false);
    expect(parseStockItemInput({ ...base, name: "" }).ok).toBe(false);
  });

  it("formula: fragranza obbligatoria, righe vuote ignorate, doppioni rifiutati", () => {
    expect(
      parseFormulaInput({
        fragranceQty: "16,4",
        lines: [
          { itemId: 1, qty: "182,26" },
          { itemId: 2, qty: "" },
        ],
      }),
    ).toEqual({ ok: true, value: { fragranceQty: 16.4, lines: [{ itemId: 1, qty: 182.26 }] } });
    expect(parseFormulaInput({ fragranceQty: "", lines: [] }).ok).toBe(false);
    expect(
      parseFormulaInput({
        fragranceQty: "1",
        lines: [
          { itemId: 1, qty: "1" },
          { itemId: 1, qty: "2" },
        ],
      }),
    ).toEqual({ ok: false, error: "La stessa voce compare due volte nella formula." });
    expect(parseFormulaInput({ fragranceQty: "1", lines: [{ itemId: "x", qty: "1" }] }).ok).toBe(
      false,
    );
  });
});
```

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/stock.test.ts`
Expected: FAIL, modulo mancante.

- [ ] **Step 3: Scrivi `src/lib/stock.ts`**

```ts
import { z } from "zod";

/**
 * Magazzino unico delle materie prime (Step 44): niente prezzi, quantità nell'unità dell'elemento.
 * Le produzioni di candele e spray pescano da qui.
 */

export const STOCK_CATEGORIES = ["ingredienti", "accessori", "fragranze"] as const;
export type StockCategory = (typeof STOCK_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<StockCategory, string> = {
  ingredienti: "Ingredienti",
  accessori: "Accessori",
  fragranze: "Fragranze",
};

export const STOCK_UNITS = ["g", "ml", "pz"] as const;
export type StockUnit = (typeof STOCK_UNITS)[number];

export const STOCK_USES = ["candele", "spray", "entrambi"] as const;
export type StockUse = (typeof STOCK_USES)[number];
export const USE_LABELS: Record<StockUse, string> = {
  candele: "Candele",
  spray: "Spray",
  entrambi: "Candele e spray",
};

export const PRODUCTION_KINDS = ["candela", "spray"] as const;
export type ProductionKind = (typeof PRODUCTION_KINDS)[number];
export const isProductionKind = (v: unknown): v is ProductionKind =>
  v === "candela" || v === "spray";
export const KIND_TITLES: Record<ProductionKind, string> = { candela: "Candele", spray: "Spray" };

/** Uso che corrisponde al tipo di produzione. */
export const useOf = (kind: ProductionKind) => (kind === "candela" ? "candele" : "spray");

/** L'elemento si può usare per quel tipo di produzione. */
export const fitsKind = (uses: StockUse, kind: ProductionKind) =>
  uses === "entrambi" || uses === useOf(kind);

/** "1 candela", "12 candele", "3 spray" */
export const piecesLabel = (kind: ProductionKind, n: number) =>
  kind === "spray" ? `${n} spray` : `${n} ${n === 1 ? "candela" : "candele"}`;

export interface StockItem {
  id: number;
  name: string;
  category: StockCategory;
  unit: StockUnit;
  uses: StockUse;
  stock_qty: number;
  original_name: string | null;
  supplier: string | null;
  url: string | null;
  note: string | null;
  updated_at: string;
  updated_by: number | null;
}

/** Riga di formula per un pezzo; item_id null = posto della fragranza (scelta nel calcolatore). */
export interface FormulaLine {
  id: number;
  kind: ProductionKind;
  item_id: number | null;
  qty: number;
}

/** Riga della produzione unica. */
export interface PlanRow {
  id: number;
  kind: ProductionKind;
  fragrance_id: number;
  qty: number;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export const MAX_PIECES = 9999;

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** Numero scritto a mano con al massimo 3 decimali ("12,5") o null. */
function parseNumber(text: unknown): number | null {
  const v = str(text).trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(v)) return null;
  return Number(v);
}

/** Quantità di una formula o di un arrivo: maggiore di zero. */
export function parseQty(text: unknown): number | null {
  const n = parseNumber(text);
  return n !== null && n > 0 ? n : null;
}

/** Giacenza vera (Correggi): zero compreso. */
export const parseStock = (text: unknown): number | null => parseNumber(text);

/** Pezzi interi da 1 a 9999. */
export function parsePieces(text: unknown): number | null {
  const v = str(text).trim();
  if (!/^\d{1,4}$/.test(v)) return null;
  const n = Number(v);
  return n >= 1 && n <= MAX_PIECES ? n : null;
}

/** 182.26 → "182,26" (per i campi modificabili) */
export const qtyToInput = (n: number) => String(n).replace(".", ",");

const qtyFmt = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 3 });
/** 1094 → "1094", 12.5 → "12,5", −9 con il segno meno tipografico */
export const formatQty = (n: number) => qtyFmt.format(n).replace("-", "−");
export const formatAmount = (n: number, unit: StockUnit) => `${formatQty(n)} ${unit}`;

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const itemSchema = z.object({
  name: z.string().trim().min(1, "Scrivi il nome").max(80, "Nome troppo lungo"),
  category: z.enum(STOCK_CATEGORIES, { error: "Categoria non valida" }),
  unit: z.enum(STOCK_UNITS, { error: "Unità non valida" }),
  uses: z.enum(STOCK_USES, { error: "Uso non valido" }),
  originalName: optionalText(120, "Nome originale troppo lungo"),
  supplier: optionalText(80, "Fornitore troppo lungo"),
  url: optionalText(500, "Link troppo lungo").refine(
    (v) => v === null || /^https?:\/\/\S+$/.test(v),
    "Il link deve iniziare con https://",
  ),
  note: optionalText(1000, "Nota troppo lunga"),
});

export type StockItemInput = z.output<typeof itemSchema>;

/** Modulo Nuovo elemento / Modifica. Nome originale, fornitore e link valgono solo per le fragranze. */
export function parseStockItemInput(data: Record<string, unknown>): Parsed<StockItemInput> {
  const r = itemSchema.safeParse({
    name: str(data.name),
    category: str(data.category),
    unit: str(data.unit),
    uses: str(data.uses),
    originalName: str(data.originalName),
    supplier: str(data.supplier),
    url: str(data.url),
    note: str(data.note),
  });
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  const v = r.data;
  if (v.category !== "fragranze") {
    return { ok: true, value: { ...v, originalName: null, supplier: null, url: null } };
  }
  return { ok: true, value: v };
}

export interface FormulaInput {
  fragranceQty: number;
  lines: { itemId: number; qty: number }[];
}

/** Formula di un tipo: grammi di fragranza per pezzo + righe; quantità vuota = riga tolta. */
export function parseFormulaInput(data: {
  fragranceQty: unknown;
  lines: { itemId: unknown; qty: unknown }[];
}): Parsed<FormulaInput> {
  const fragranceQty = parseQty(data.fragranceQty);
  if (fragranceQty === null) {
    return { ok: false, error: "Fragranza per pezzo: scrivi i grammi, per esempio 16,4." };
  }
  const lines: FormulaInput["lines"] = [];
  const seen = new Set<number>();
  for (const l of data.lines) {
    if (str(l.qty).trim() === "") continue;
    const qty = parseQty(l.qty);
    if (qty === null) return { ok: false, error: "Quantità non valida: usa per esempio 182,26." };
    const itemId = Number(l.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) return { ok: false, error: "Voce non valida." };
    if (seen.has(itemId)) {
      return { ok: false, error: "La stessa voce compare due volte nella formula." };
    }
    seen.add(itemId);
    lines.push({ itemId, qty });
  }
  return { ok: true, value: { fragranceQty, lines } };
}
```

- [ ] **Step 4: Lancia i test**

Run: `npx vitest run src/lib/stock.test.ts`
Expected: PASS. Se `formatAmount(1094, "g")` restituisce "1.094 g", la versione di Intl raggruppa le migliaia. In quel caso aggiungi `useGrouping: false` a `qtyFmt`, perché negli screenshot dello Step 43 si vede "1094 g", senza puntino.

- [ ] **Step 5: Commit**

```bash
npx prettier --write src/lib/stock*.ts && npx vitest run src/lib/stock.test.ts >/dev/null && git add src/lib/stock.ts src/lib/stock.test.ts && git commit -m "Step 44: magazzino, tipi e letture"
```

---

### Task 3: Fabbisogno, cosa puoi realizzare, lista della spesa (logica pura)

**Files:**

- Create: `src/lib/stock-production.ts`
- Test: `src/lib/stock-production.test.ts`

**Interfaces:**

- Consumes: tutto quanto la Task 2 produce.
- Produces:
  - **Dati**: `interface StockData { items: readonly StockItem[]; formula: readonly FormulaLine[]; plan: readonly PlanRow[] }`.
  - **Formula e fragranze**:
    - `formulaOf(kind, d): { fragranceQty: number | null; lines: { item: StockItem; qty: number }[] }`;
    - `fragrancesFor(kind, items): StockItem[]`.
  - **Fabbisogno**:
    - `interface Need { item: StockItem; raw: number; need: number; stock: number; missing: number }`;
    - `needsFor(kind, fragranceId: number, qty: number, d): Parsed<Need[]>`: la fragranza per prima, poi le materie in ordine di nome;
    - `shortages(needs: readonly Need[]): Need[]`.
  - **Cosa puoi realizzare**:
    - `interface CanMakeRow { fragrance: StockItem; pieces: number; limit: StockItem }`;
    - `canMake(kind, d): { rows: CanMakeRow[]; leftovers: StockItem[] }`.
  - **Lista della spesa**:
    - `interface ShoppingGroup { category: StockCategory; needs: Need[] }`;
    - `shoppingList(d): { groups: ShoppingGroup[]; errors: string[] }`.

- [ ] **Step 1: Scrivi i test**

```ts
import { describe, expect, it } from "vitest";
import type { FormulaLine, StockItem } from "./stock";
import {
  canMake,
  fragrancesFor,
  needsFor,
  shoppingList,
  shortages,
  type StockData,
} from "./stock-production";

// Valori di esempio, non dati veri
const item = (
  id: number,
  name: string,
  category: StockItem["category"],
  unit: StockItem["unit"],
  uses: StockItem["uses"],
  stock: number,
): StockItem => ({
  id,
  name,
  category,
  unit,
  uses,
  stock_qty: stock,
  original_name: null,
  supplier: null,
  url: null,
  note: null,
  updated_at: "x",
  updated_by: null,
});

const cera = item(1, "Cera", "ingredienti", "g", "candele", 5000);
const bicchiere = item(2, "Bicchiere", "accessori", "pz", "candele", 4);
const alcool = item(3, "Alcool", "ingredienti", "ml", "spray", 1000);
const lavanda = item(10, "Lavanda", "fragranze", "g", "candele", 50);
const mare = item(11, "Mare", "fragranze", "g", "spray", 0);
const bosco = item(12, "Bosco", "fragranze", "g", "entrambi", 98.4);
const ambra = item(13, "Ambra", "fragranze", "g", "candele", 8);
const items = [cera, bicchiere, alcool, lavanda, mare, bosco, ambra];
const formula: FormulaLine[] = [
  { id: 1, kind: "candela", item_id: 1, qty: 182.26 },
  { id: 2, kind: "candela", item_id: null, qty: 16.4 },
  { id: 3, kind: "candela", item_id: 2, qty: 1 },
  { id: 4, kind: "spray", item_id: null, qty: 23 },
  { id: 5, kind: "spray", item_id: 3, qty: 152 },
];
const d: StockData = { items, formula, plan: [] };

describe("fabbisogno", () => {
  it("fragranze per tipo, in ordine di nome", () => {
    expect(fragrancesFor("candela", items).map((i) => i.name)).toEqual([
      "Ambra",
      "Bosco",
      "Lavanda",
    ]);
    expect(fragrancesFor("spray", items).map((i) => i.name)).toEqual(["Bosco", "Mare"]);
  });

  it("6 candele Lavanda: fragranza, poi materie per nome, per eccesso", () => {
    const r = needsFor("candela", 10, 6, d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.map((n) => [n.item.name, n.need, n.stock, n.missing])).toEqual([
      ["Lavanda", 99, 50, 49], // 16,4 × 6 = 98,4 → 99; mancano 48,4 → 49
      ["Bicchiere", 6, 4, 2],
      ["Cera", 1094, 5000, 0], // 182,26 × 6 = 1093,56 → 1094
    ]);
    expect(shortages(r.value).map((n) => n.item.name)).toEqual(["Lavanda", "Bicchiere"]);
  });

  it("giacenza uguale al fabbisogno col decimale: non manca nulla", () => {
    const r = needsFor("candela", 12, 6, {
      ...d,
      items: items.map((i) => (i.id === 2 ? { ...i, stock_qty: 6 } : i)),
    });
    expect(r.ok && shortages(r.value)).toEqual([]); // Bosco: 98,4 g in casa, servono 98,39999…
  });

  it("errori: fragranza mancante, non adatta, formula senza fragranza", () => {
    expect(needsFor("candela", 99, 1, d)).toEqual({ ok: false, error: "Fragranza non trovata." });
    expect(needsFor("candela", 11, 1, d)).toEqual({
      ok: false,
      error: "Mare non è segnata per le candele.",
    });
    expect(needsFor("candela", 10, 1, { ...d, formula: [] })).toEqual({
      ok: false,
      error: "La formula delle candele non ha la riga Fragranza.",
    });
  });
});

describe("cosa puoi realizzare", () => {
  it("pezzi con tutte le materie, chi limita, fondi da finire", () => {
    const r = canMake("candela", d);
    expect(r.rows.map((x) => [x.fragrance.name, x.pieces, x.limit.name])).toEqual([
      ["Bosco", 4, "Bicchiere"], // fragranza per 6, bicchieri 4
      ["Lavanda", 3, "Lavanda"], // 50 / 16,4 = 3,04
    ]);
    expect(r.leftovers.map((i) => i.name)).toEqual(["Ambra"]); // 8 g < 16,4 g
  });

  it("a parità vince la fragranza; formula senza fragranza: niente", () => {
    const tie = { ...d, items: items.map((i) => (i.id === 2 ? { ...i, stock_qty: 3 } : i)) };
    expect(
      canMake("candela", tie).rows.find((x) => x.fragrance.name === "Lavanda")?.limit.name,
    ).toBe("Lavanda");
    expect(canMake("candela", { ...d, formula: [] })).toEqual({ rows: [], leftovers: [] });
  });
});

describe("lista della spesa", () => {
  it("somma per materia fra candele e spray, gruppi Fragranze, Ingredienti, Accessori", () => {
    const s = shoppingList({
      ...d,
      plan: [
        { id: 1, kind: "candela", fragrance_id: 12, qty: 2 }, // Bosco 32,8
        { id: 2, kind: "spray", fragrance_id: 12, qty: 1 }, // Bosco 23
        { id: 3, kind: "candela", fragrance_id: 10, qty: 1 },
      ],
    });
    expect(s.errors).toEqual([]);
    expect(
      s.groups.map((g) => [g.category, g.needs.map((n) => [n.item.name, n.need, n.missing])]),
    ).toEqual([
      [
        "fragranze",
        [
          ["Bosco", 56, 0],
          ["Lavanda", 17, 0],
        ],
      ], // 55,8 → 56; 98,4 in casa
      [
        "ingredienti",
        [
          ["Alcool", 152, 0],
          ["Cera", 547, 0],
        ],
      ], // 182,26 × 3 = 546,78
      ["accessori", [["Bicchiere", 3, 0]]],
    ]);
  });

  it("fragranza diventata non adatta: errore, il resto continua", () => {
    const s = shoppingList({
      ...d,
      plan: [
        { id: 1, kind: "spray", fragrance_id: 10, qty: 1 }, // Lavanda è solo per candele
        { id: 2, kind: "spray", fragrance_id: 11, qty: 1 },
      ],
    });
    expect(s.errors).toEqual(["Spray: Lavanda non è segnata per gli spray."]);
    expect(s.groups[0].needs.map((n) => [n.item.name, n.missing])).toEqual([["Mare", 23]]);
  });
});
```

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/stock-production.test.ts`
Expected: FAIL, modulo mancante.

- [ ] **Step 3: Scrivi `src/lib/stock-production.ts`**

```ts
import {
  fitsKind,
  KIND_TITLES,
  PRODUCTION_KINDS,
  type FormulaLine,
  type Parsed,
  type PlanRow,
  type ProductionKind,
  type StockCategory,
  type StockItem,
} from "./stock";

/**
 * Produzione (Step 44): fabbisogno dalla formula, cosa si può realizzare con il magazzino e lista
 * della spesa. Funzioni pure. Quantità per eccesso all'unità intera, pezzi per difetto.
 */

const EPS = 1e-9;
/** Per eccesso, ignorando i resti della virgola mobile (98.39999999 → 99, 3.0000000000000004 → 3). */
export const ceilUnit = (x: number) => Math.ceil(x - EPS);
const floorPieces = (stock: number, perPiece: number) =>
  stock <= 0 || perPiece <= 0 ? 0 : Math.floor(stock / perPiece + EPS);
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "it");

const OF_KIND: Record<ProductionKind, string> = { candela: "delle candele", spray: "degli spray" };
const FOR_KIND: Record<ProductionKind, string> = { candela: "le candele", spray: "gli spray" };

export interface StockData {
  items: readonly StockItem[];
  formula: readonly FormulaLine[];
  plan: readonly PlanRow[];
}

/** Grammi di fragranza per pezzo (null se manca la riga) e materie della formula, per nome. */
export function formulaOf(kind: ProductionKind, d: Pick<StockData, "items" | "formula">) {
  const byId = new Map(d.items.map((i) => [i.id, i]));
  const own = d.formula.filter((l) => l.kind === kind);
  const fragranceQty = own.find((l) => l.item_id === null)?.qty ?? null;
  const lines = own
    .flatMap((l) => {
      const item = l.item_id === null ? undefined : byId.get(l.item_id);
      return item ? [{ item, qty: l.qty }] : [];
    })
    .sort((a, b) => byName(a.item, b.item));
  return { fragranceQty, lines };
}

export const fragrancesFor = (kind: ProductionKind, items: readonly StockItem[]) =>
  items.filter((i) => i.category === "fragranze" && fitsKind(i.uses, kind)).sort(byName);

export interface Need {
  item: StockItem;
  /** Quantità esatta (per scalare il magazzino) */
  raw: number;
  /** Quantità da mostrare, per eccesso */
  need: number;
  stock: number;
  /** Quanto manca, per eccesso (0 se basta) */
  missing: number;
}

const toNeed = (item: StockItem, raw: number): Need => {
  const stock = Math.max(0, item.stock_qty);
  return {
    item,
    raw,
    need: ceilUnit(raw),
    stock: item.stock_qty,
    missing: raw > stock + EPS ? ceilUnit(raw - stock) : 0,
  };
};

/** Cosa serve per qty pezzi con quella fragranza: la fragranza per prima, poi le materie. */
export function needsFor(
  kind: ProductionKind,
  fragranceId: number,
  qty: number,
  d: Pick<StockData, "items" | "formula">,
): Parsed<Need[]> {
  const f = formulaOf(kind, d);
  if (f.fragranceQty === null) {
    return { ok: false, error: `La formula ${OF_KIND[kind]} non ha la riga Fragranza.` };
  }
  const frag = d.items.find((i) => i.id === fragranceId && i.category === "fragranze");
  if (!frag) return { ok: false, error: "Fragranza non trovata." };
  if (!fitsKind(frag.uses, kind)) {
    return { ok: false, error: `${frag.name} non è segnata per ${FOR_KIND[kind]}.` };
  }
  return {
    ok: true,
    value: [toNeed(frag, f.fragranceQty * qty), ...f.lines.map((l) => toNeed(l.item, l.qty * qty))],
  };
}

export const shortages = (needs: readonly Need[]) => needs.filter((n) => n.missing > 0);

export interface CanMakeRow {
  fragrance: StockItem;
  pieces: number;
  /** La materia (o la fragranza) che finisce prima */
  limit: StockItem;
}

/**
 * Per ogni fragranza del tipo con giacenza: pezzi possibili con tutto il magazzino e chi limita
 * (a parità la fragranza). Le fragranze che non bastano per un pezzo sono fondi da finire.
 */
export function canMake(
  kind: ProductionKind,
  d: Pick<StockData, "items" | "formula">,
): { rows: CanMakeRow[]; leftovers: StockItem[] } {
  const f = formulaOf(kind, d);
  if (f.fragranceQty === null) return { rows: [], leftovers: [] };
  const rows: CanMakeRow[] = [];
  const leftovers: StockItem[] = [];
  for (const fragrance of fragrancesFor(kind, d.items)) {
    if (fragrance.stock_qty <= 0) continue;
    let pieces = floorPieces(fragrance.stock_qty, f.fragranceQty);
    if (pieces === 0) {
      leftovers.push(fragrance);
      continue;
    }
    let limit = fragrance;
    for (const l of f.lines) {
      const p = floorPieces(l.item.stock_qty, l.qty);
      if (p < pieces) {
        pieces = p;
        limit = l.item;
      }
    }
    rows.push({ fragrance, pieces, limit });
  }
  rows.sort((a, b) => b.pieces - a.pieces || byName(a.fragrance, b.fragrance));
  return { rows, leftovers };
}

export interface ShoppingGroup {
  category: StockCategory;
  needs: Need[];
}

const GROUP_ORDER: StockCategory[] = ["fragranze", "ingredienti", "accessori"];

/** Tutto quello che serve alla produzione, sommato per materia, con quanto manca. */
export function shoppingList(d: StockData): { groups: ShoppingGroup[]; errors: string[] } {
  const raw = new Map<number, { item: StockItem; raw: number }>();
  const errors: string[] = [];
  for (const kind of PRODUCTION_KINDS) {
    for (const r of d.plan.filter((p) => p.kind === kind)) {
      const n = needsFor(kind, r.fragrance_id, r.qty, d);
      if (!n.ok) {
        const msg = `${KIND_TITLES[kind]}: ${n.error}`;
        if (!errors.includes(msg)) errors.push(msg);
        continue;
      }
      for (const x of n.value) {
        const t = raw.get(x.item.id) ?? { item: x.item, raw: 0 };
        t.raw += x.raw;
        raw.set(x.item.id, t);
      }
    }
  }
  const needs = [...raw.values()].map((t) => toNeed(t.item, t.raw));
  return {
    groups: GROUP_ORDER.map((category) => ({
      category,
      needs: needs
        .filter((n) => n.item.category === category)
        .sort((a, b) => byName(a.item, b.item)),
    })).filter((g) => g.needs.length > 0),
    errors,
  };
}
```

- [ ] **Step 4: Lancia i test**

Run: `npx vitest run src/lib/stock-production.test.ts`
Expected: PASS. Se un numero atteso non torna, rifai il conto a mano del commento del test prima di cambiare il codice.

- [ ] **Step 5: Commit**

```bash
npx prettier --write src/lib/stock-production*.ts && npx vitest run src/lib/stock-production.test.ts >/dev/null && git add src/lib/stock-production*.ts && git commit -m "Step 44: fabbisogno, cosa puoi realizzare, lista della spesa"
```

---

### Task 4: Magazzino su D1 (repository)

**Files:**

- Create: `src/lib/stock-repo.ts`
- Test: `src/lib/stock-repo.test.ts`

**Interfaces:**

- Consumes: Task 2 e Task 3.
- Produces:
  - **Lettura**: `getStockData(db): Promise<StockData>`.
  - **Elementi**:
    - `saveStockItem(db, id: number | null, v: StockItemInput, by: number | null): Promise<"ok" | "duplicate" | "missing" | "category">`;
    - `deleteStockItem(db, id): Promise<"ok" | "used" | "missing">`.
  - **Giacenze**:
    - `receiveStock(db, id, qty, by): Promise<boolean>`;
    - `correctStock(db, id, qty, by): Promise<boolean>`.
  - **Formula**: `saveFormula(db, kind, v: FormulaInput): Promise<void>`.
  - **Produzione**:
    - `addToPlan(db, kind, fragranceId, qty, by): Promise<void>`;
    - `setPlanQty(db, id, qty, by): Promise<boolean>`;
    - `removePlanRow(db, id): Promise<void>`;
    - `clearPlan(db): Promise<void>`.
  - **Prodotta**: `markProduced(db, id, by): Promise<{ ok: true; label: string } | { ok: false; error: string }>`.

- [ ] **Step 1: Scrivi i test**

```ts
import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  addToPlan,
  clearPlan,
  correctStock,
  deleteStockItem,
  getStockData,
  markProduced,
  receiveStock,
  removePlanRow,
  saveFormula,
  saveStockItem,
  setPlanQty,
} from "./stock-repo";

// Valori di esempio, non dati veri
const input = (
  name: string,
  category: "ingredienti" | "accessori" | "fragranze",
  unit: "g" | "ml" | "pz",
  uses: "candele" | "spray" | "entrambi" = "candele",
) => ({
  name,
  category,
  unit,
  uses,
  originalName: null,
  supplier: null,
  url: null,
  note: null,
});

async function seeded() {
  const db = createTestDb();
  await saveStockItem(db, null, input("Cera", "ingredienti", "g"), 1);
  await saveStockItem(db, null, input("Bicchiere", "accessori", "pz"), 1);
  await saveStockItem(db, null, input("Bosco", "fragranze", "g", "entrambi"), 1);
  const id = async (name: string) =>
    (await getStockData(db)).items.find((i) => i.name === name)!.id;
  const ids = {
    cera: await id("Cera"),
    bicchiere: await id("Bicchiere"),
    bosco: await id("Bosco"),
  };
  await saveFormula(db, "candela", {
    fragranceQty: 16.4,
    lines: [
      { itemId: ids.cera, qty: 182.26 },
      { itemId: ids.bicchiere, qty: 1 },
    ],
  });
  return { db, ids };
}

const stock = async (db: ReturnType<typeof createTestDb>, id: number) =>
  (await getStockData(db)).items.find((i) => i.id === id)!.stock_qty;
const movements = (db: ReturnType<typeof createTestDb>) =>
  db.raw
    .prepare("SELECT item_id, kind, delta, stock_after, note FROM stock_movements ORDER BY id")
    .all();

describe("magazzino su D1", () => {
  it("nuovo, modifica, doppioni senza maiuscole, cambio di categoria vietato", async () => {
    const { db, ids } = await seeded();
    expect(await saveStockItem(db, null, input("cera", "ingredienti", "g"), 1)).toBe("duplicate");
    expect(await saveStockItem(db, ids.cera, input("Cera di soia", "ingredienti", "g"), 1)).toBe(
      "ok",
    );
    expect(await saveStockItem(db, ids.cera, input("Cera di soia", "fragranze", "g"), 1)).toBe(
      "category",
    );
    expect(await saveStockItem(db, 999, input("X", "accessori", "pz"), 1)).toBe("missing");
    expect((await getStockData(db)).items.map((i) => i.name)).toEqual([
      "Bicchiere",
      "Bosco",
      "Cera di soia",
    ]);
  });

  it("arrivo e correzione registrano il movimento", async () => {
    const { db, ids } = await seeded();
    expect(await receiveStock(db, ids.bosco, 98.4, 1)).toBe(true);
    expect(await correctStock(db, ids.bosco, 90, 1)).toBe(true);
    expect(await receiveStock(db, 999, 1, 1)).toBe(false);
    expect(await stock(db, ids.bosco)).toBe(90);
    expect(movements(db)).toEqual([
      { item_id: ids.bosco, kind: "arrivo", delta: 98.4, stock_after: 98.4, note: null },
      { item_id: ids.bosco, kind: "correzione", delta: -8.4, stock_after: 90, note: null },
    ]);
  });

  it("non si elimina un elemento usato in una formula o nella produzione", async () => {
    const { db, ids } = await seeded();
    expect(await deleteStockItem(db, ids.cera)).toBe("used");
    await addToPlan(db, "candela", ids.bosco, 1, 1);
    expect(await deleteStockItem(db, ids.bosco)).toBe("used");
    await clearPlan(db);
    expect(await deleteStockItem(db, ids.bosco)).toBe("ok");
    expect(await deleteStockItem(db, ids.bosco)).toBe("missing");
  });

  it("la formula si sostituisce e prende solo voci adatte al tipo", async () => {
    const { db, ids } = await seeded();
    await saveStockItem(db, null, input("Alcool", "ingredienti", "ml", "spray"), 1);
    const alcool = (await getStockData(db)).items.find((i) => i.name === "Alcool")!.id;
    await saveFormula(db, "candela", {
      fragranceQty: 20,
      lines: [
        { itemId: ids.cera, qty: 100 },
        { itemId: alcool, qty: 5 }, // solo spray: ignorato
        { itemId: ids.bosco, qty: 5 }, // fragranza: ignorata
      ],
    });
    const f = (await getStockData(db)).formula.map((l) => [l.kind, l.item_id, l.qty]);
    expect(f).toEqual([
      ["candela", null, 20],
      ["candela", ids.cera, 100],
    ]);
  });

  it("produzione: somma fino a 9999, pezzi, togli", async () => {
    const { db, ids } = await seeded();
    await addToPlan(db, "candela", ids.bosco, 6, 1);
    await addToPlan(db, "candela", ids.bosco, 9998, 1);
    await addToPlan(db, "spray", ids.bosco, 2, 1);
    let plan = (await getStockData(db)).plan;
    expect(plan.map((r) => [r.kind, r.qty])).toEqual([
      ["candela", 9999],
      ["spray", 2],
    ]);
    expect(await setPlanQty(db, plan[0].id, 6, 1)).toBe(true);
    expect(await setPlanQty(db, 999, 6, 1)).toBe(false);
    await removePlanRow(db, plan[1].id);
    plan = (await getStockData(db)).plan;
    expect(plan.map((r) => [r.kind, r.qty])).toEqual([["candela", 6]]);
  });

  it("Prodotta: scala il magazzino col decimale esatto, registra e toglie la riga", async () => {
    const { db, ids } = await seeded();
    await receiveStock(db, ids.bosco, 98.4, 1);
    await receiveStock(db, ids.cera, 2000, 1);
    await receiveStock(db, ids.bicchiere, 6, 1);
    await addToPlan(db, "candela", ids.bosco, 6, 1);
    const [row] = (await getStockData(db)).plan;
    expect(await markProduced(db, row.id, 1)).toEqual({ ok: true, label: "6 candele Bosco" });
    expect(await stock(db, ids.bosco)).toBe(0); // 98,4 − 98,4
    expect(await stock(db, ids.cera)).toBe(906.44); // 2000 − 1093,56
    expect(await stock(db, ids.bicchiere)).toBe(0);
    expect((await getStockData(db)).plan).toEqual([]);
    const prod = db.raw
      .prepare(
        "SELECT item_id, delta, note FROM stock_movements WHERE kind = 'produzione' ORDER BY id",
      )
      .all();
    expect(prod).toEqual([
      { item_id: ids.bosco, delta: -98.4, note: "6 candele Bosco" },
      { item_id: ids.bicchiere, delta: -6, note: "6 candele Bosco" },
      { item_id: ids.cera, delta: -1093.56, note: "6 candele Bosco" },
    ]);
    expect(await markProduced(db, row.id, 1)).toEqual({
      ok: false,
      error: "Riga non trovata: forse è già stata segnata come prodotta.",
    });
  });

  it("Prodotta bloccata se manca qualcosa: nulla cambia", async () => {
    const { db, ids } = await seeded();
    await receiveStock(db, ids.bosco, 200, 1);
    await receiveStock(db, ids.cera, 2000, 1);
    await receiveStock(db, ids.bicchiere, 4, 1);
    await addToPlan(db, "candela", ids.bosco, 6, 1);
    const [row] = (await getStockData(db)).plan;
    expect(await markProduced(db, row.id, 1)).toEqual({
      ok: false,
      error: "Non basta: Bicchiere: servono 6 pz, ne hai 4 pz.",
    });
    expect(await stock(db, ids.bosco)).toBe(200);
    expect((await getStockData(db)).plan).toHaveLength(1);
  });

  it("Prodotta con fragranza diventata non adatta: errore, nulla cambia", async () => {
    const { db, ids } = await seeded();
    await receiveStock(db, ids.bosco, 200, 1);
    await addToPlan(db, "candela", ids.bosco, 1, 1);
    await saveStockItem(db, ids.bosco, input("Bosco", "fragranze", "g", "spray"), 1);
    const [row] = (await getStockData(db)).plan;
    expect(await markProduced(db, row.id, 1)).toEqual({
      ok: false,
      error: "Bosco non è segnata per le candele.",
    });
    expect(await stock(db, ids.bosco)).toBe(200);
  });
});
```

- [ ] **Step 2: Lancia e guarda fallire**

Run: `npx vitest run src/lib/stock-repo.test.ts`
Expected: FAIL, modulo mancante.

- [ ] **Step 3: Scrivi `src/lib/stock-repo.ts`**

```ts
import type { D1Database } from "./db/d1";
import {
  formatAmount,
  MAX_PIECES,
  piecesLabel,
  useOf,
  type FormulaInput,
  type FormulaLine,
  type PlanRow,
  type ProductionKind,
  type StockItem,
  type StockItemInput,
} from "./stock";
import { needsFor, shortages, type StockData } from "./stock-production";

/** Magazzino, formule e produzione unica su D1 (Step 44). */

const now = () => new Date().toISOString();
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export async function getStockData(db: D1Database): Promise<StockData> {
  const [items, formula, plan] = await Promise.all([
    db.prepare("SELECT * FROM stock_items ORDER BY name COLLATE NOCASE").all<StockItem>(),
    db
      .prepare("SELECT id, kind, item_id, qty FROM stock_formula_lines ORDER BY id")
      .all<FormulaLine>(),
    db.prepare("SELECT id, kind, fragrance_id, qty FROM stock_plan ORDER BY id").all<PlanRow>(),
  ]);
  return { items: items.results, formula: formula.results, plan: plan.results };
}

const stockOf = (db: D1Database, id: number) =>
  db
    .prepare("SELECT stock_qty, category FROM stock_items WHERE id = ?")
    .bind(id)
    .first<{ stock_qty: number; category: string }>();

/** Nuovo elemento (giacenza 0) o modifica; fra fragranze e altre categorie non si passa. */
export async function saveStockItem(
  db: D1Database,
  id: number | null,
  v: StockItemInput,
  by: number | null,
): Promise<"ok" | "duplicate" | "missing" | "category"> {
  if (id !== null) {
    const cur = await stockOf(db, id);
    if (!cur) return "missing";
    if ((cur.category === "fragranze") !== (v.category === "fragranze")) return "category";
  }
  const dup = await db
    .prepare("SELECT 1 AS x FROM stock_items WHERE name = ? COLLATE NOCASE AND id IS NOT ?")
    .bind(v.name, id)
    .first();
  if (dup) return "duplicate";
  const values = [
    v.name,
    v.category,
    v.unit,
    v.uses,
    v.originalName,
    v.supplier,
    v.url,
    v.note,
    now(),
    by,
  ];
  if (id === null) {
    await db
      .prepare(
        `INSERT INTO stock_items (name, category, unit, uses, original_name, supplier, url, note,
           updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...values)
      .run();
  } else {
    await db
      .prepare(
        `UPDATE stock_items SET name = ?, category = ?, unit = ?, uses = ?, original_name = ?,
           supplier = ?, url = ?, note = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
      )
      .bind(...values, id)
      .run();
  }
  return "ok";
}

/** Elimina solo se nessuna formula né la produzione lo usano (i movimenti se ne vanno con lui). */
export async function deleteStockItem(
  db: D1Database,
  id: number,
): Promise<"ok" | "used" | "missing"> {
  if (!(await stockOf(db, id))) return "missing";
  const used = await db
    .prepare(
      `SELECT 1 AS x FROM stock_formula_lines WHERE item_id = ?
       UNION ALL SELECT 1 FROM stock_plan WHERE fragrance_id = ? LIMIT 1`,
    )
    .bind(id, id)
    .first();
  if (used) return "used";
  await db.prepare("DELETE FROM stock_items WHERE id = ?").bind(id).run();
  return "ok";
}

const movement = (
  db: D1Database,
  id: number,
  kind: "arrivo" | "correzione",
  delta: number,
  at: string,
  by: number | null,
) =>
  db
    .prepare(
      `INSERT INTO stock_movements (item_id, kind, delta, stock_after, note, created_at, created_by)
       SELECT id, ?, ?, stock_qty, NULL, ?, ? FROM stock_items WHERE id = ?`,
    )
    .bind(kind, delta, at, by, id);

/** Merce arrivata: aggiunge alla giacenza. */
export async function receiveStock(db: D1Database, id: number, qty: number, by: number | null) {
  if (!(await stockOf(db, id))) return false;
  const at = now();
  await db.batch([
    db
      .prepare(
        "UPDATE stock_items SET stock_qty = round(stock_qty + ?, 3), updated_at = ?, updated_by = ? WHERE id = ?",
      )
      .bind(qty, at, by, id),
    movement(db, id, "arrivo", qty, at, by),
  ]);
  return true;
}

/** Giacenza vera scritta a mano: registra la differenza. */
export async function correctStock(db: D1Database, id: number, qty: number, by: number | null) {
  const cur = await stockOf(db, id);
  if (!cur) return false;
  const at = now();
  await db.batch([
    db
      .prepare("UPDATE stock_items SET stock_qty = ?, updated_at = ?, updated_by = ? WHERE id = ?")
      .bind(round3(qty), at, by, id),
    movement(db, id, "correzione", round3(qty - cur.stock_qty), at, by),
  ]);
  return true;
}

/** Sostituisce la formula del tipo: posto fragranza + righe su voci adatte (non fragranze). */
export async function saveFormula(db: D1Database, kind: ProductionKind, v: FormulaInput) {
  await db.batch([
    db.prepare("DELETE FROM stock_formula_lines WHERE kind = ?").bind(kind),
    db
      .prepare("INSERT INTO stock_formula_lines (kind, item_id, qty) VALUES (?, NULL, ?)")
      .bind(kind, v.fragranceQty),
    ...v.lines.map((l) =>
      db
        .prepare(
          `INSERT INTO stock_formula_lines (kind, item_id, qty)
           SELECT ?, id, ? FROM stock_items
           WHERE id = ? AND category <> 'fragranze' AND uses IN ('entrambi', ?)`,
        )
        .bind(kind, l.qty, l.itemId, useOf(kind)),
    ),
  ]);
}

/** Aggiunge pezzi; se tipo e fragranza ci sono già li somma (al massimo 9999). */
export async function addToPlan(
  db: D1Database,
  kind: ProductionKind,
  fragranceId: number,
  qty: number,
  by: number | null,
) {
  const at = now();
  await db
    .prepare(
      `INSERT INTO stock_plan (kind, fragrance_id, qty, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (kind, fragrance_id) DO UPDATE SET qty = MIN(qty + excluded.qty, ?),
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    )
    .bind(kind, fragranceId, Math.min(qty, MAX_PIECES), at, by, at, by, MAX_PIECES)
    .run();
}

export async function setPlanQty(db: D1Database, id: number, qty: number, by: number | null) {
  const row = await db.prepare("SELECT 1 AS x FROM stock_plan WHERE id = ?").bind(id).first();
  if (!row) return false;
  await db
    .prepare("UPDATE stock_plan SET qty = ?, updated_at = ?, updated_by = ? WHERE id = ?")
    .bind(qty, now(), by, id)
    .run();
  return true;
}

export async function removePlanRow(db: D1Database, id: number) {
  await db.prepare("DELETE FROM stock_plan WHERE id = ?").bind(id).run();
}

export async function clearPlan(db: D1Database) {
  await db.prepare("DELETE FROM stock_plan").run();
}

/**
 * Riga prodotta: se tutto basta scala il magazzino (quantità esatte), registra i movimenti e toglie
 * la riga in un solo batch; altrimenti non tocca nulla. Ogni scrittura è condizionata all'esistenza
 * della riga: con due richieste ravvicinate il magazzino scala una volta sola.
 */
export async function markProduced(
  db: D1Database,
  id: number,
  by: number | null,
): Promise<{ ok: true; label: string } | { ok: false; error: string }> {
  const d = await getStockData(db);
  const row = d.plan.find((r) => r.id === id);
  if (!row)
    return { ok: false, error: "Riga non trovata: forse è già stata segnata come prodotta." };
  const needs = needsFor(row.kind, row.fragrance_id, row.qty, d);
  if (!needs.ok) return needs;
  const short = shortages(needs.value);
  if (short.length > 0) {
    const list = short
      .map(
        (n) =>
          `${n.item.name}: servono ${formatAmount(n.need, n.item.unit)}, ne hai ${formatAmount(n.stock, n.item.unit)}`,
      )
      .join("; ");
    return { ok: false, error: `Non basta: ${list}.` };
  }
  const label = `${piecesLabel(row.kind, row.qty)} ${needs.value[0].item.name}`;
  const at = now();
  const guard = "EXISTS (SELECT 1 FROM stock_plan WHERE id = ?)";
  await db.batch([
    ...needs.value.flatMap((n) => [
      db
        .prepare(
          `UPDATE stock_items SET stock_qty = MAX(0, round(stock_qty - ?, 3)), updated_at = ?,
             updated_by = ? WHERE id = ? AND ${guard}`,
        )
        .bind(n.raw, at, by, n.item.id, id),
      db
        .prepare(
          `INSERT INTO stock_movements (item_id, kind, delta, stock_after, note, created_at, created_by)
           SELECT id, 'produzione', ?, stock_qty, ?, ?, ? FROM stock_items WHERE id = ? AND ${guard}`,
        )
        .bind(-round3(n.raw), label, at, by, n.item.id, id),
    ]),
    db.prepare("DELETE FROM stock_plan WHERE id = ?").bind(id),
  ]);
  return { ok: true, label };
}
```

- [ ] **Step 4: Lancia i test**

Run: `npx vitest run src/lib/stock-repo.test.ts`
Expected: PASS.

Note per il debug:

- **Ordine dei movimenti** in "Prodotta": segue `needsFor` (fragranza, poi materie per nome: Bicchiere, Cera). Se non coincide, controlla l'ordine di `formulaOf`.
- **Decimali**: se `stock(db, ids.cera)` dà 906.4399999, controlla `round(…, 3)` nella UPDATE.

- [ ] **Step 5: Commit**

```bash
npx prettier --write src/lib/stock-repo*.ts && npx vitest run src/lib/stock-repo.test.ts >/dev/null && git add src/lib/stock-repo*.ts && git commit -m "Step 44: magazzino su D1, produzione e Prodotta"
```

---

### Task 5: Via il codice dello Step 43, menu e rimandi

**Files:**

- Delete: `src/app/(cassa)/margini/`, `src/app/(cassa)/fragranze/`, tutto `src/app/(cassa)/produzione/` tranne `lista/print-button.tsx` (che si sposta), `src/lib/costs.ts`, `src/lib/costs.test.ts`, `src/lib/costs-repo.ts`, `src/lib/costs-repo.test.ts`, `src/lib/material-categories.ts`, `src/lib/product-kinds.ts`, `src/lib/fragrances.ts`, `src/lib/fragrances.test.ts`, `src/lib/fragrances-repo.ts`, `src/lib/fragrances-repo.test.ts`, `src/lib/production-plan.ts`, `src/lib/production-plan.test.ts`, `src/lib/production-plan-repo.ts`, `src/lib/production-plan-repo.test.ts`, `src/lib/production-repo.ts`, `scripts/import-costs.mjs`
- Move: `src/app/(cassa)/produzione/lista/print-button.tsx` → `src/app/(cassa)/lista-spesa/stampa/print-button.tsx`
- Modify: `src/components/layout/main-nav.tsx`, `next.config.ts`, `package.json` (togli `costs:import`)

- [ ] **Step 1: Sposta e togli**

```bash
mkdir -p "src/app/(cassa)/lista-spesa/stampa"
git mv "src/app/(cassa)/produzione/lista/print-button.tsx" "src/app/(cassa)/lista-spesa/stampa/print-button.tsx"
git rm -rq "src/app/(cassa)/margini" "src/app/(cassa)/fragranze" "src/app/(cassa)/produzione"
git rm -q src/lib/costs.ts src/lib/costs.test.ts src/lib/costs-repo.ts src/lib/costs-repo.test.ts \
  src/lib/material-categories.ts src/lib/product-kinds.ts src/lib/fragrances.ts src/lib/fragrances.test.ts \
  src/lib/fragrances-repo.ts src/lib/fragrances-repo.test.ts src/lib/production-plan.ts \
  src/lib/production-plan.test.ts src/lib/production-plan-repo.ts src/lib/production-plan-repo.test.ts \
  src/lib/production-repo.ts scripts/import-costs.mjs
```

Togli da `package.json` la riga `"costs:import": "node scripts/import-costs.mjs"` (attenzione alla virgola della riga prima).

- [ ] **Step 2: Rimandi in `next.config.ts`**

Sostituisci la funzione `redirects` e il commento sopra:

```ts
  // Collegamenti salvati alle pagine degli Step 42-43, sostituite dallo Step 44
  async redirects() {
    return [
      { source: "/costi", destination: "/statistiche", permanent: true },
      { source: "/margini", destination: "/statistiche", permanent: true },
      { source: "/fragranze", destination: "/magazzino", permanent: true },
      { source: "/produzione", destination: "/produzione/candele", permanent: true },
      { source: "/produzione/lista", destination: "/lista-spesa/stampa", permanent: true },
    ];
  },
```

- [ ] **Step 3: Menu** in `src/components/layout/main-nav.tsx`

Nella sezione con `href: "/statistiche"`:

- cambia `label: "Statistiche"` (quello della sezione, non della sottovoce) in `label: "Magazzino e dati"`;
- sostituisci le sottovoci con:

```ts
      { href: "/statistiche", label: "Statistiche" },
      { href: "/magazzino", label: "Magazzino" },
      { href: "/produzione/candele", label: "Produzione candele" },
      { href: "/produzione/spray", label: "Produzione spray" },
      { href: "/lista-spesa", label: "Lista della spesa" },
```

Aggiorna i commenti del file che parlano di margini, produzione e fragranze:

- in cima: "sotto Magazzino e dati le statistiche, il magazzino, le due produzioni e la lista della spesa";
- sopra la sezione: "Dati di tutti i mercatini, magazzino e produzione: servono anche senza evento attivo".

Poi esegui `grep -n "icon\|Statistiche" src/components/layout/main-nav.tsx` e controlla due cose:

- se l'etichetta lunga "Magazzino e dati" viene troncata sul telefono, lascia che la riga dei figli scorra come già fa;
- se il menu attivo usa `startsWith(href)`, `/produzione/candele` resta evidenziata solo sotto la sua voce.

- [ ] **Step 4: Controlli**

Run: `npm run typecheck && npm run lint && npm test > /tmp/t5.log 2>&1; echo exit=$?; grep -E "Tests " /tmp/t5.log; grep -rnE "lib/(costs|fragrances|production-plan|production-repo|product-kinds|material-categories)" src scripts`
Expected:

- typecheck e lint verdi;
- test verdi (exit=0);
- grep vuoto.

Se qualche file fuori dalle cartelle tolte importava quei moduli, fermati e annota una Ruling. La spec dice che non succede (verificato il 2026-12-11).

- [ ] **Step 5: Commit**

```bash
git add -A src scripts next.config.ts package.json && git commit -m "Step 44: via Margini, Fragranze e la Produzione dello Step 43; menu Magazzino e dati"
```

---

### Task 6: Pagina Magazzino

**Files:**

- Create: `src/app/(cassa)/magazzino/page.tsx`, `src/app/(cassa)/magazzino/actions.ts`, `src/app/(cassa)/magazzino/stock-list.tsx`

**Interfaces:**

- Consumes: `parseStockItemInput`, `parseQty`, `parseStock`, `StockItem`, `CATEGORY_LABELS`, `USE_LABELS`, `STOCK_*`, `formatAmount`, `qtyToInput` (Task 2); `getStockData`, `saveStockItem`, `receiveStock`, `correctStock`, `deleteStockItem` (Task 4).
- Produces: le azioni seguenti, tutte `Promise<{ ok: true } | { ok: false; error: string }>`:
  - `saveStockItemAction(id: number | null, data: Record<string, string>)`;
  - `receiveStockAction(id: number, qty: string)`;
  - `correctStockAction(id: number, qty: string)`;
  - `deleteStockItemAction(id: number)`.

- [ ] **Step 1: `magazzino/actions.ts`**

```ts
"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { parseQty, parseStock, parseStockItemInput } from "@/lib/stock";
import { correctStock, deleteStockItem, receiveStock, saveStockItem } from "@/lib/stock-repo";
import { systemLog } from "@/lib/system-log";

export type StockResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: StockResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: StockResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const MISSING: StockResult = { ok: false, error: "Elemento non trovato: ricarica la pagina." };
const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

async function guarded(what: string, fn: () => Promise<StockResult>): Promise<StockResult> {
  try {
    return await fn();
  } catch (e) {
    await systemLog(getDb(), {
      level: "error",
      source: "server",
      message: `Magazzino: ${what} non riuscito`,
      detail: e instanceof Error ? e.message : String(e),
    }).catch(() => {});
    return FAILED;
  }
}

export async function saveStockItemAction(
  id: number | null,
  data: Record<string, string>,
): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (id !== null && !validId(id)) return MISSING;
  const parsed = parseStockItemInput(data ?? {});
  if (!parsed.ok) return parsed;
  return guarded("salvataggio elemento", async () => {
    const r = await saveStockItem(getDb(), id, parsed.value, me.id);
    if (r === "duplicate") {
      return { ok: false, error: `Esiste già un elemento chiamato «${parsed.value.name}».` };
    }
    if (r === "category") {
      return {
        ok: false,
        error:
          "Una fragranza non può diventare un'altra categoria (e viceversa): creane uno nuovo.",
      };
    }
    if (r === "missing") return MISSING;
    refresh();
    return { ok: true };
  });
}

export async function receiveStockAction(id: number, qty: string): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return MISSING;
  const n = parseQty(qty);
  if (n === null) return { ok: false, error: "Arrivati: scrivi una quantità, per esempio 250." };
  return guarded("carico arrivo", async () => {
    if (!(await receiveStock(getDb(), id, n, me.id))) return MISSING;
    refresh();
    return { ok: true };
  });
}

export async function correctStockAction(id: number, qty: string): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return MISSING;
  const n = parseStock(qty);
  if (n === null) return { ok: false, error: "Giacenza non valida: scrivi per esempio 240 o 0." };
  return guarded("correzione giacenza", async () => {
    if (!(await correctStock(getDb(), id, n, me.id))) return MISSING;
    refresh();
    return { ok: true };
  });
}

export async function deleteStockItemAction(id: number): Promise<StockResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return MISSING;
  return guarded("eliminazione elemento", async () => {
    const r = await deleteStockItem(getDb(), id);
    if (r === "used") {
      return {
        ok: false,
        error: "È usato in una formula o nella produzione: toglilo prima da lì.",
      };
    }
    if (r === "missing") return MISSING;
    refresh();
    return { ok: true };
  });
}
```

- [ ] **Step 2: `magazzino/stock-list.tsx`**

```tsx
"use client";

import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS, TEXTAREA_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CATEGORY_LABELS,
  formatAmount,
  qtyToInput,
  STOCK_CATEGORIES,
  STOCK_UNITS,
  STOCK_USES,
  USE_LABELS,
  type StockCategory,
  type StockItem,
} from "@/lib/stock";
import { cn } from "@/lib/utils";
import {
  correctStockAction,
  deleteStockItemAction,
  receiveStockAction,
  saveStockItemAction,
} from "./actions";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";
type Filter = "tutti" | "candele" | "spray";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "tutti", label: "Tutti" },
  { key: "candele", label: "Candele" },
  { key: "spray", label: "Spray" },
];

/** Magazzino: ricerca, filtro per uso, tre gruppi, giacenza in sola lettura con Arrivati e Correggi. */
export function StockList({ items, usedIds }: { items: StockItem[]; usedIds: number[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("tutti");
  const [adding, setAdding] = useState(false);
  const used = new Set(usedIds);
  const q = query.trim().toLowerCase();
  const visible = items.filter(
    (i) =>
      (filter === "tutti" || i.uses === "entrambi" || i.uses === filter) &&
      (q === "" ||
        i.name.toLowerCase().includes(q) ||
        (i.original_name ?? "").toLowerCase().includes(q)),
  );

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          type="search"
          aria-label="Cerca nel magazzino"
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

      {STOCK_CATEGORIES.map((c) => {
        const inCat = visible.filter((i) => i.category === c);
        if (inCat.length === 0) return null;
        return (
          <Section key={c} id={c} title={`${CATEGORY_LABELS[c]} (${inCat.length})`}>
            <ul className="rounded-lg border border-linea bg-card">
              {inCat.map((item) => (
                <StockRow key={item.id} item={item} used={used.has(item.id)} />
              ))}
            </ul>
          </Section>
        );
      })}
      {visible.length === 0 ? (
        <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
          {items.length === 0
            ? "Il magazzino è vuoto: aggiungi il primo elemento."
            : "Nessun elemento trovato."}
        </p>
      ) : null}

      {adding ? (
        <div className="rounded-lg border border-linea bg-card p-4 md:p-5">
          <ItemForm item={null} used={false} onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button
          variant="outline"
          className="self-start max-sm:h-11 max-sm:w-full"
          onClick={() => setAdding(true)}
        >
          Nuovo elemento
        </Button>
      )}
    </div>
  );
}

type Mode = "view" | "edit" | "correct";

function StockRow({ item, used }: { item: StockItem; used: boolean }) {
  const [mode, setMode] = useState<Mode>("view");
  if (mode === "edit") {
    return (
      <li className="border-t border-linea px-4 py-3 first:border-t-0">
        <ItemForm item={item} used={used} onDone={() => setMode("view")} />
      </li>
    );
  }
  const details = [
    USE_LABELS[item.uses],
    item.category === "fragranze" ? item.original_name : null,
    item.category === "fragranze" ? item.supplier : null,
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-3 border-t border-linea px-4 py-3 first:border-t-0 lg:flex-row lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{item.name}</span>
        <span className="text-xs text-muted-foreground">
          {details.join(" · ")}
          {item.url ? (
            <>
              {" · "}
              <a
                href={item.url}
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
        {item.note ? <span className="text-xs text-muted-foreground">{item.note}</span> : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <span
          className={cn(
            "flex h-10 min-w-24 items-center justify-end rounded-md bg-muted px-3 font-semibold tabular-nums",
            item.stock_qty <= 0 && "text-muted-foreground",
          )}
          aria-label={`Giacenza di ${item.name}`}
        >
          {formatAmount(item.stock_qty, item.unit)}
        </span>
        {mode === "correct" ? (
          <CorrectForm item={item} onDone={() => setMode("view")} />
        ) : (
          <>
            <ArrivalForm item={item} />
            <div className="flex gap-2 [&>button]:max-sm:h-10 [&>button]:max-sm:flex-1">
              <Button variant="outline" size="sm" onClick={() => setMode("correct")}>
                Correggi
              </Button>
              <Button variant="outline" size="sm" onClick={() => setMode("edit")}>
                Modifica
              </Button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

/** "Arrivati" + Carica: aggiunge alla giacenza. */
function ArrivalForm({ item }: { item: StockItem }) {
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const r = await receiveStockAction(item.id, value);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`${item.name}: +${value.trim()} ${item.unit}`);
      setValue("");
    });
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="relative">
        <Input
          aria-label={`Arrivati di ${item.name}`}
          placeholder="Arrivati"
          inputMode="decimal"
          value={value}
          disabled={pending}
          onChange={(e) => setValue(e.target.value)}
          className="w-32 pr-9 text-right tabular-nums"
        />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
          {item.unit}
        </span>
      </div>
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="max-sm:h-10"
        disabled={pending || value.trim() === ""}
      >
        Carica
      </Button>
    </form>
  );
}

/** Correggi: si scrive la giacenza vera e si conferma. */
function CorrectForm({ item, onDone }: { item: StockItem; onDone: () => void }) {
  const [value, setValue] = useState(qtyToInput(item.stock_qty));
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const r = await correctStockAction(item.id, value);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`${item.name}: giacenza corretta`);
      onDone();
    });
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Input
        aria-label={`Giacenza vera di ${item.name}`}
        inputMode="decimal"
        value={value}
        disabled={pending}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        className="w-32 text-right tabular-nums"
      />
      <div className="flex gap-2 [&>button]:max-sm:h-10 [&>button]:max-sm:flex-1">
        <Button type="submit" size="sm" disabled={pending}>
          Salva giacenza
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onDone}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

function ItemForm({
  item,
  used,
  onDone,
}: {
  item: StockItem | null;
  used: boolean;
  onDone: () => void;
}) {
  const key = item?.id ?? "new";
  const field = (id: string) => `magazzino-${key}-${id}`;
  const [category, setCategory] = useState<StockCategory>(item?.category ?? "accessori");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const isFragrance = category === "fragranze";

  const submit = (form: HTMLFormElement) =>
    start(async () => {
      const data = Object.fromEntries(
        [...new FormData(form).entries()].map(([k, v]) => [k, String(v)]),
      );
      const r = await saveStockItemAction(item?.id ?? null, data);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(item ? "Elemento aggiornato" : "Elemento aggiunto");
      onDone();
    });

  const remove = () =>
    start(async () => {
      if (!item) return;
      const r = await deleteStockItemAction(item.id);
      if (!r.ok) {
        setError(r.error);
        setConfirmDelete(false);
        return;
      }
      toast.success("Elemento eliminato");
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
          <Label htmlFor={field("name")}>Nome</Label>
          <Input id={field("name")} name="name" defaultValue={item?.name} maxLength={80} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("category")}>Categoria</Label>
          <select
            id={field("category")}
            name="category"
            className={SELECT_CLASS}
            value={category}
            onChange={(e) => setCategory(e.target.value as StockCategory)}
          >
            {STOCK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("unit")}>Unità</Label>
          <select
            id={field("unit")}
            name="unit"
            className={SELECT_CLASS}
            defaultValue={item?.unit ?? (isFragrance ? "g" : "pz")}
          >
            {STOCK_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          {item ? (
            <p className="text-xs text-muted-foreground">
              Cambiare l&apos;unità non converte la giacenza: correggila dopo.
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field("uses")}>Uso</Label>
          <select
            id={field("uses")}
            name="uses"
            className={SELECT_CLASS}
            defaultValue={item?.uses ?? "entrambi"}
          >
            {STOCK_USES.map((u) => (
              <option key={u} value={u}>
                {USE_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
        {isFragrance ? (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("originalName")}>
                Nome originale{" "}
                <span className="font-normal text-muted-foreground">(facoltativo)</span>
              </Label>
              <Input
                id={field("originalName")}
                name="originalName"
                defaultValue={item?.original_name ?? ""}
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
                defaultValue={item?.supplier ?? ""}
                maxLength={80}
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor={field("url")}>
                Link al prodotto{" "}
                <span className="font-normal text-muted-foreground">(facoltativo)</span>
              </Label>
              <Input
                id={field("url")}
                name="url"
                type="url"
                defaultValue={item?.url ?? ""}
                maxLength={500}
                placeholder="https://"
              />
            </div>
          </>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={field("note")}>
          Note <span className="font-normal text-muted-foreground">(facoltative)</span>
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
        {item ? (
          used ? (
            <p className="self-center text-xs text-muted-foreground">
              Usato in una formula o nella produzione: non si può eliminare.
            </p>
          ) : confirmDelete ? (
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
              Conferma eliminazione
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="text-mattone sm:ml-auto"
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

- [ ] **Step 3: `magazzino/page.tsx`**

```tsx
import type { Metadata } from "next";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { getStockData } from "@/lib/stock-repo";
import { StockList } from "./stock-list";

export const metadata: Metadata = { title: "Magazzino" };

/** Magazzino unico (Step 44): giacenze, arrivi e correzioni; le produzioni pescano da qui. */
export default async function MagazzinoPage() {
  await connection();
  const { items, formula, plan } = await getStockData(getDb());
  const usedIds = [
    ...new Set([
      ...formula.flatMap((l) => (l.item_id !== null ? [l.item_id] : [])),
      ...plan.map((r) => r.fragrance_id),
    ]),
  ];
  return (
    <Page>
      <PageHeader
        title="Magazzino"
        description="Tutte le materie prime con quanto ne hai. Quando arriva merce scrivila in Arrivati; se un numero è sbagliato usa Correggi. Le produzioni di candele e spray pescano da qui."
      />
      <StockList items={items} usedIds={usedIds} />
    </Page>
  );
}
```

- [ ] **Step 4: Lint e tipi**

Run: `npx prettier --write "src/app/(cassa)/magazzino" && npx eslint "src/app/(cassa)/magazzino" && npm run typecheck`
Expected: nessun errore. Se la classe `bg-muted` non esiste nel tema (`grep -n "muted" src/app/globals.css`), usa lo sfondo dei campi in sola lettura già usato altrove (`grep -rn "readOnly\|bg-crema" src/components | head`).

- [ ] **Step 5: Commit**

```bash
git add "src/app/(cassa)/magazzino" && git commit -m "Step 44: pagina Magazzino (arrivi, correzioni, elementi)"
```

---

### Task 7: Produzione candele e Produzione spray

**Files:**

- Create: `src/app/(cassa)/produzione/actions.ts`, `src/app/(cassa)/produzione/production-page.tsx`, `src/app/(cassa)/produzione/calculator.tsx`, `src/app/(cassa)/produzione/can-make.tsx`, `src/app/(cassa)/produzione/formula-editor.tsx`, `src/app/(cassa)/produzione/candele/page.tsx`, `src/app/(cassa)/produzione/spray/page.tsx`

**Interfaces:**

- Consumes: Task 2, 3, 4.
- Produces (in `produzione/actions.ts`, usate anche dalla Task 8), tutte `Promise<ActionResult>`:
  - `addToPlanAction(kind: string, fragranceId: number, qty: string)`;
  - `saveFormulaAction(kind: string, data: { fragranceQty: string; lines: { itemId: number; qty: string }[] })`;
  - `setPlanQtyAction(id: number, qty: string)`;
  - `removePlanRowAction(id: number)`;
  - `clearPlanAction()`;
  - `markProducedAction(id: number)`.

- [ ] **Step 1: `produzione/actions.ts`**

```ts
"use server";

import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { isProductionKind, parseFormulaInput, parsePieces, MAX_PIECES } from "@/lib/stock";
import { needsFor } from "@/lib/stock-production";
import {
  addToPlan,
  clearPlan,
  getStockData,
  markProduced,
  removePlanRow,
  saveFormula,
  setPlanQty,
} from "@/lib/stock-repo";
import { systemLog } from "@/lib/system-log";

export type ActionResult = { ok: true } | { ok: false; error: string };
const NOT_LOGGED: ActionResult = { ok: false, error: "Sessione scaduta: accedi di nuovo." };
const FAILED: ActionResult = { ok: false, error: "Salvataggio non riuscito: riprova tra poco." };
const PIECES: ActionResult = { ok: false, error: `Pezzi: un numero intero da 1 a ${MAX_PIECES}.` };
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

/** Aggiunge alla produzione dopo aver ricontrollato formula e fragranza sul server. */
export async function addToPlanAction(
  kind: string,
  fragranceId: number,
  qty: string,
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!isProductionKind(kind)) return { ok: false, error: "Tipo di produzione non valido." };
  if (!validId(fragranceId)) return { ok: false, error: "Scegli la fragranza." };
  const n = parsePieces(qty);
  if (n === null) return PIECES;
  return guarded("aggiunta alla produzione", async () => {
    const db = getDb();
    const check = needsFor(kind, fragranceId, n, await getStockData(db));
    if (!check.ok) return check;
    await addToPlan(db, kind, fragranceId, n, me.id);
    refresh();
    return { ok: true };
  });
}

export async function saveFormulaAction(
  kind: string,
  data: { fragranceQty: string; lines: { itemId: number; qty: string }[] },
): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!isProductionKind(kind)) return { ok: false, error: "Tipo di produzione non valido." };
  const parsed = parseFormulaInput({
    fragranceQty: data?.fragranceQty,
    lines: Array.isArray(data?.lines) ? data.lines : [],
  });
  if (!parsed.ok) return parsed;
  return guarded("salvataggio formula", async () => {
    await saveFormula(getDb(), kind, parsed.value);
    refresh();
    return { ok: true };
  });
}

export async function setPlanQtyAction(id: number, qty: string): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  const n = parsePieces(qty);
  if (n === null) return PIECES;
  return guarded("modifica della produzione", async () => {
    if (!(await setPlanQty(getDb(), id, n, me.id))) {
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
  return guarded("riga della produzione", async () => {
    await removePlanRow(getDb(), id);
    refresh();
    return { ok: true };
  });
}

export async function clearPlanAction(): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  return guarded("svuotamento della produzione", async () => {
    await clearPlan(getDb());
    refresh();
    return { ok: true };
  });
}

/** Riga prodotta: scala il magazzino o dice cosa manca. */
export async function markProducedAction(id: number): Promise<ActionResult> {
  const me = await currentUser();
  if (!me) return NOT_LOGGED;
  if (!validId(id)) return { ok: false, error: "Riga non valida." };
  return guarded("produzione completata", async () => {
    const r = await markProduced(getDb(), id, me.id);
    if (!r.ok) return r;
    refresh();
    return { ok: true };
  });
}
```

- [ ] **Step 2: `produzione/calculator.tsx`**

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatAmount, parsePieces, piecesLabel, type ProductionKind } from "@/lib/stock";
import { fragrancesFor, needsFor, type StockData } from "@/lib/stock-production";
import { addToPlanAction } from "./actions";

const ERROR_CLASS = "rounded-md bg-mattone-chiaro px-4 py-3 text-sm text-mattone";

/** Fragranza + pezzi → cosa serve, quanto ne hai, quanto manca; poi "Aggiungi alla produzione". */
export function Calculator({ kind, data }: { kind: ProductionKind; data: StockData }) {
  const choices = fragrancesFor(kind, data.items);
  const [fragranceId, setFragranceId] = useState("");
  const [qty, setQty] = useState("6");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = parsePieces(qty);
  const result =
    fragranceId !== "" && n !== null ? needsFor(kind, Number(fragranceId), n, data) : null;

  const add = () =>
    start(async () => {
      const r = await addToPlanAction(kind, Number(fragranceId), qty);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setError(null);
      const name = choices.find((f) => f.id === Number(fragranceId))?.name ?? "";
      toast.success(`${piecesLabel(kind, n ?? 0)} ${name}: aggiunte alla produzione`);
    });

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`calc-${kind}-fragranza`}>Fragranza</Label>
          <select
            id={`calc-${kind}-fragranza`}
            className={SELECT_CLASS}
            value={fragranceId}
            onChange={(e) => {
              setFragranceId(e.target.value);
              setError(null);
            }}
          >
            <option value="">
              {choices.length > 0 ? "Scegli…" : "Nessuna fragranza in magazzino"}
            </option>
            {choices.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} · {formatAmount(f.stock_qty, f.unit)} in casa
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`calc-${kind}-pezzi`}>Pezzi</Label>
          <Input
            id={`calc-${kind}-pezzi`}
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
          <p className="text-muted-foreground">Scegli fragranza e pezzi: qui vedi cosa serve.</p>
        ) : !result.ok ? (
          <p className="text-mattone">{result.error}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {result.value.map((x, i) => (
              <li key={x.item.id} className={i === 0 ? "font-medium" : undefined}>
                {x.item.name}: {formatAmount(x.need, x.item.unit)}
                <span className={x.missing > 0 ? "text-mattone" : "text-muted-foreground"}>
                  {" "}
                  · ne hai {formatAmount(x.stock, x.item.unit)}
                  {x.missing > 0 ? `, mancano ${formatAmount(x.missing, x.item.unit)}` : " ✓"}
                </span>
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
        Aggiungi alla produzione
      </Button>
    </div>
  );
}
```

- [ ] **Step 3: `produzione/can-make.tsx`**

```tsx
import Link from "next/link";
import { formatAmount, piecesLabel, type ProductionKind, type StockItem } from "@/lib/stock";
import type { CanMakeRow } from "@/lib/stock-production";

/** Cosa puoi realizzare con il magazzino (con la materia che limita) e fondi da finire. */
export function CanMake({
  kind,
  rows,
  leftovers,
}: {
  kind: ProductionKind;
  rows: CanMakeRow[];
  leftovers: StockItem[];
}) {
  if (rows.length === 0 && leftovers.length === 0) {
    return (
      <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
        Nessuna fragranza in giacenza per questo tipo: carica gli arrivi in{" "}
        <Link href="/magazzino" className="underline underline-offset-2">
          Magazzino
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
      <ul className="flex flex-col rounded-lg border border-linea bg-card text-sm">
        {rows.map((r) => (
          <li
            key={r.fragrance.id}
            className="flex flex-col gap-0.5 border-t border-linea px-4 py-2.5 first:border-t-0 sm:flex-row sm:justify-between sm:gap-3"
          >
            <span>
              <span className="font-medium">{r.fragrance.name}</span>{" "}
              <span className="text-muted-foreground">
                ({formatAmount(r.fragrance.stock_qty, r.fragrance.unit)})
              </span>
            </span>
            <span className="tabular-nums">
              {piecesLabel(kind, r.pieces)}
              <span
                className={r.limit.id === r.fragrance.id ? "text-muted-foreground" : "text-mattone"}
              >
                {" "}
                · limita: {r.limit.id === r.fragrance.id ? "la fragranza" : r.limit.name}
              </span>
            </span>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="px-4 py-2.5 text-muted-foreground">
            Nessuna fragranza basta per un pezzo.
          </li>
        ) : null}
      </ul>
      <div className="flex flex-col gap-2 rounded-lg border border-linea bg-card px-4 py-3 text-sm">
        <h3 className="font-semibold">Fondi da finire</h3>
        <ul className="flex flex-col gap-1">
          {leftovers.map((f) => (
            <li key={f.id} className="flex justify-between gap-3">
              <span>{f.name}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatAmount(f.stock_qty, f.unit)}
              </span>
            </li>
          ))}
          {leftovers.length === 0 ? <li className="text-muted-foreground">Nessun fondo.</li> : null}
        </ul>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: `produzione/formula-editor.tsx`**

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SELECT_CLASS } from "@/components/ui/field-classes";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fitsKind,
  formatAmount,
  qtyToInput,
  type ProductionKind,
  type StockItem,
} from "@/lib/stock";
import { formulaOf, type StockData } from "@/lib/stock-production";
import { saveFormulaAction } from "./actions";

/** Formula per un pezzo: grammi di fragranza + materie del magazzino adatte al tipo. */
export function FormulaEditor({ kind, data }: { kind: ProductionKind; data: StockData }) {
  const [editing, setEditing] = useState(false);
  const f = formulaOf(kind, data);
  if (editing) return <FormulaForm kind={kind} data={data} onDone={() => setEditing(false)} />;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col text-sm">
        <li className="flex justify-between gap-3 border-t border-linea py-1.5 first:border-t-0">
          <span>
            Fragranza <span className="text-muted-foreground">(scelta nel calcolatore)</span>
          </span>
          <span className="tabular-nums">
            {f.fragranceQty !== null ? formatAmount(f.fragranceQty, "g") : "—"}
          </span>
        </li>
        {f.lines.map((l) => (
          <li key={l.item.id} className="flex justify-between gap-3 border-t border-linea py-1.5">
            <span>{l.item.name}</span>
            <span className="tabular-nums">{formatAmount(l.qty, l.item.unit)}</span>
          </li>
        ))}
      </ul>
      <Button variant="outline" className="self-start max-sm:h-11" onClick={() => setEditing(true)}>
        Modifica formula
      </Button>
    </div>
  );
}

type FormLine = { itemId: number; qty: string };

function FormulaForm({
  kind,
  data,
  onDone,
}: {
  kind: ProductionKind;
  data: StockData;
  onDone: () => void;
}) {
  const f = formulaOf(kind, data);
  const [fragranceQty, setFragranceQty] = useState(
    f.fragranceQty !== null ? qtyToInput(f.fragranceQty) : "",
  );
  const [lines, setLines] = useState<FormLine[]>(
    f.lines.map((l) => ({ itemId: l.item.id, qty: qtyToInput(l.qty) })),
  );
  const [toAdd, setToAdd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byId = new Map(data.items.map((i) => [i.id, i]));
  const present = new Set(lines.map((l) => l.itemId));
  const free = data.items.filter(
    (i: StockItem) => i.category !== "fragranze" && fitsKind(i.uses, kind) && !present.has(i.id),
  );

  const save = () =>
    start(async () => {
      const r = await saveFormulaAction(kind, { fragranceQty, lines });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success("Formula salvata");
      onDone();
    });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Per un pezzo</legend>
        <QtyRow
          id={`formula-${kind}-fragranza`}
          label="Fragranza (scelta nel calcolatore)"
          unit="g"
          value={fragranceQty}
          onChange={setFragranceQty}
        />
        {lines.map((l, idx) => {
          const item = byId.get(l.itemId);
          return (
            <QtyRow
              key={l.itemId}
              id={`formula-${kind}-${l.itemId}`}
              label={item?.name ?? "Voce eliminata"}
              unit={item?.unit ?? "pz"}
              value={l.qty}
              onChange={(v) => setLines(lines.map((x, i) => (i === idx ? { ...x, qty: v } : x)))}
              onRemove={() => setLines(lines.filter((_, i) => i !== idx))}
            />
          );
        })}
        <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
          <select
            aria-label="Voce da aggiungere"
            className={SELECT_CLASS}
            value={toAdd}
            onChange={(e) => setToAdd(e.target.value)}
          >
            <option value="">
              {free.length > 0 ? "Aggiungi una voce del magazzino…" : "Nessun'altra voce adatta"}
            </option>
            {free.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            className="max-md:h-10"
            disabled={!toAdd}
            onClick={() => {
              setLines([...lines, { itemId: Number(toAdd), qty: "1" }]);
              setToAdd("");
            }}
          >
            Aggiungi
          </Button>
        </div>
      </fieldset>
      {error ? (
        <p role="alert" className="rounded-md bg-mattone-chiaro px-3 py-2 text-sm text-mattone">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row [&>button]:max-sm:h-11">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvataggio…" : "Salva formula"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

function QtyRow({
  id,
  label,
  unit,
  value,
  onChange,
  onRemove,
}: {
  id: string;
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_7rem_auto] items-center gap-2">
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          value={value}
          className="pr-10 text-right"
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
          {unit}
        </span>
      </div>
      {onRemove ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:h-10"
          onClick={onRemove}
        >
          Togli
        </Button>
      ) : (
        <span className="w-14" aria-hidden />
      )}
    </div>
  );
}
```

- [ ] **Step 5: `produzione/production-page.tsx` e le due pagine**

```tsx
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { KIND_TITLES, type ProductionKind } from "@/lib/stock";
import { canMake } from "@/lib/stock-production";
import { getStockData } from "@/lib/stock-repo";
import { Calculator } from "./calculator";
import { CanMake } from "./can-make";
import { FormulaEditor } from "./formula-editor";

/** Produzione di candele o spray (Step 44): calcolatore, cosa puoi realizzare, formula. */
export async function ProductionPage({ kind }: { kind: ProductionKind }) {
  await connection();
  const data = await getStockData(getDb());
  const { rows, leftovers } = canMake(kind, data);
  const inPlan = data.plan.filter((r) => r.kind === kind).length;
  return (
    <Page>
      <PageHeader
        title={`Produzione ${KIND_TITLES[kind].toLowerCase()}`}
        description={
          <>
            Scegli fragranza e pezzi: vedi cosa serve e lo aggiungi alla produzione. La produzione e
            cosa comprare sono nella{" "}
            <Link href="/lista-spesa" className="underline underline-offset-2">
              Lista della spesa
            </Link>
            {inPlan > 0
              ? ` (${inPlan} ${inPlan === 1 ? "riga" : "righe"} di ${KIND_TITLES[kind].toLowerCase()})`
              : ""}
            .
          </>
        }
      />
      <Section id="calcolatore" title="Calcolatore">
        <Calculator kind={kind} data={data} />
      </Section>
      <Section
        id="realizzabili"
        title="Cosa puoi realizzare"
        description="Con tutto quello che hai in magazzino, secondo la formula."
      >
        <CanMake kind={kind} rows={rows} leftovers={leftovers} />
      </Section>
      <details id="formula" className="rounded-lg border border-linea bg-card">
        <summary className="cursor-pointer px-4 py-3 font-semibold">Formula</summary>
        <div className="border-t border-linea p-4">
          <FormulaEditor kind={kind} data={data} />
        </div>
      </details>
    </Page>
  );
}
```

`src/app/(cassa)/produzione/candele/page.tsx`:

```tsx
import type { Metadata } from "next";
import { ProductionPage } from "../production-page";

export const metadata: Metadata = { title: "Produzione candele" };

export default function ProduzioneCandelePage() {
  return <ProductionPage kind="candela" />;
}
```

`src/app/(cassa)/produzione/spray/page.tsx`:

```tsx
import type { Metadata } from "next";
import { ProductionPage } from "../production-page";

export const metadata: Metadata = { title: "Produzione spray" };

export default function ProduzioneSprayPage() {
  return <ProductionPage kind="spray" />;
}
```

`Calculator` e `FormulaEditor` ricevono `data`, cioè elementi del magazzino, formule e produzione: nessuna chiave segreta, come nello Step 43.

- [ ] **Step 6: Lint e tipi**

Run: `npx prettier --write "src/app/(cassa)/produzione" && npx eslint "src/app/(cassa)/produzione" && npm run typecheck`
Expected: nessun errore.

- [ ] **Step 7: Commit**

```bash
git add "src/app/(cassa)/produzione" && git commit -m "Step 44: Produzione candele e spray (calcolatore, cosa puoi realizzare, formula)"
```

---

### Task 8: Lista della spesa e stampa

**Files:**

- Create: `src/app/(cassa)/lista-spesa/page.tsx`, `src/app/(cassa)/lista-spesa/plan-list.tsx`, `src/app/(cassa)/lista-spesa/shopping-view.tsx`, `src/app/(cassa)/lista-spesa/stampa/page.tsx`
- Modify: `src/app/(cassa)/lista-spesa/stampa/print-button.tsx` (spostato nella Task 5, invariato)

**Interfaces:**

- Consumes: azioni della Task 7; `shoppingList` (Task 3); `getStockData` (Task 4).

- [ ] **Step 1: `lista-spesa/shopping-view.tsx`** (vale per la pagina e per la stampa)

```tsx
import { ExternalLink } from "lucide-react";
import { CATEGORY_LABELS, formatAmount } from "@/lib/stock";
import type { ShoppingGroup } from "@/lib/stock-production";
import { cn } from "@/lib/utils";

/** Da comprare: serve · hai · manca per materia; print: link scritti per intero. */
export function ShoppingView({
  groups,
  errors,
  print = false,
}: {
  groups: ShoppingGroup[];
  errors: string[];
  print?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      {errors.length > 0 ? (
        <ul className="rounded-md bg-mattone-chiaro px-4 py-3 text-mattone">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {groups.map((g) => (
        <div key={g.category} className="flex flex-col gap-2">
          <h3 className="font-semibold">{CATEGORY_LABELS[g.category]}</h3>
          <ul className="rounded-lg border border-linea bg-card">
            {g.needs.map((n) => (
              <li
                key={n.item.id}
                className="flex flex-col gap-0.5 border-t border-linea px-4 py-2 first:border-t-0 sm:flex-row sm:justify-between sm:gap-3"
              >
                <span>
                  <span className="font-medium">{n.item.name}</span>
                  {n.item.supplier ? (
                    <span className="text-muted-foreground"> · {n.item.supplier}</span>
                  ) : null}
                  {n.item.url ? (
                    print ? (
                      <span className="block text-xs break-all text-muted-foreground">
                        {n.item.url}
                      </span>
                    ) : (
                      <a
                        href={n.item.url}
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
                  serve {formatAmount(n.need, n.item.unit)} · hai{" "}
                  {formatAmount(n.stock, n.item.unit)} ·{" "}
                  <span
                    className={cn(
                      "font-semibold",
                      n.missing > 0 ? "text-mattone" : "text-muted-foreground",
                    )}
                  >
                    {n.missing > 0 ? `manca ${formatAmount(n.missing, n.item.unit)}` : "basta"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: `lista-spesa/plan-list.tsx`**

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KIND_TITLES, PRODUCTION_KINDS, type PlanRow, type StockItem } from "@/lib/stock";
import {
  clearPlanAction,
  markProducedAction,
  removePlanRowAction,
  setPlanQtyAction,
} from "../produzione/actions";

/** Produzione in programma, divisa in Candele e Spray: pezzi, Togli, Prodotta; Svuota. */
export function PlanList({ rows, items }: { rows: PlanRow[]; items: StockItem[] }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, start] = useTransition();
  const name = (id: number) => items.find((i) => i.id === id)?.name ?? "Fragranza eliminata";

  return (
    <div className="flex flex-col gap-4">
      {PRODUCTION_KINDS.map((kind) => {
        const own = rows.filter((r) => r.kind === kind);
        if (own.length === 0) return null;
        return (
          <div key={kind} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{KIND_TITLES[kind]}</h3>
            <ul className="rounded-lg border border-linea bg-card">
              {own.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-col gap-2 border-t border-linea px-4 py-2.5 first:border-t-0 sm:flex-row sm:items-center sm:gap-3"
                >
                  <span className="min-w-0 flex-1 font-medium">{name(r.fragrance_id)}</span>
                  <div className="flex items-center gap-2 [&>button]:max-sm:h-10">
                    <QtyInput row={r} />
                    <Button
                      variant="outline"
                      size="sm"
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
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await markProducedAction(r.id);
                          if (!res.ok) {
                            toast.error(res.error, { duration: 10000 });
                            return;
                          }
                          toast.success(`${name(r.fragrance_id)}: prodotta, magazzino aggiornato`);
                        })
                      }
                    >
                      Prodotta
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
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
            Sì, svuota la produzione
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
          Svuota produzione
        </Button>
      )}
    </div>
  );
}

/** Pezzi della riga: si salvano uscendo dal campo o con Invio. */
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

- [ ] **Step 3: `lista-spesa/page.tsx`**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { getDb } from "@/lib/db/server";
import { shoppingList } from "@/lib/stock-production";
import { getStockData } from "@/lib/stock-repo";
import { PlanList } from "./plan-list";
import { ShoppingView } from "./shopping-view";

export const metadata: Metadata = { title: "Lista della spesa" };

/** Produzione unica (Step 44): righe in programma con Prodotta, e cosa comprare. */
export default async function ListaSpesaPage() {
  await connection();
  const data = await getStockData(getDb());
  const { groups, errors } = shoppingList(data);
  const empty = data.plan.length === 0;

  return (
    <Page>
      <PageHeader
        title="Lista della spesa"
        description="La produzione in programma, condivisa e salvata. Quando una riga è fatta premi Prodotta: il magazzino scala da solo."
        actions={
          empty ? null : (
            <Button
              variant="outline"
              className="max-sm:h-11"
              nativeButton={false}
              render={<Link href="/lista-spesa/stampa" />}
            >
              Scarica PDF
            </Button>
          )
        }
      />
      <Section id="programma" title="In programma">
        {empty ? (
          <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
            Nessuna produzione in programma: aggiungila da{" "}
            <Link href="/produzione/candele" className="underline underline-offset-2">
              Produzione candele
            </Link>{" "}
            o{" "}
            <Link href="/produzione/spray" className="underline underline-offset-2">
              Produzione spray
            </Link>
            .
          </p>
        ) : (
          <PlanList rows={data.plan} items={data.items} />
        )}
      </Section>
      {empty ? null : (
        <Section
          id="comprare"
          title="Da comprare"
          description="Per tutta la produzione in programma: serve · hai · manca."
        >
          <ShoppingView groups={groups} errors={errors} />
        </Section>
      )}
    </Page>
  );
}
```

- [ ] **Step 4: `lista-spesa/stampa/page.tsx`**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { KIND_TITLES, piecesLabel, PRODUCTION_KINDS } from "@/lib/stock";
import { shoppingList } from "@/lib/stock-production";
import { getStockData } from "@/lib/stock-repo";
import { formatDate } from "@/lib/time";
import { ShoppingView } from "../shopping-view";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Lista della spesa" };

/** Produzione e cose da comprare, da stampare o salvare in PDF. */
export default async function StampaListaPage() {
  await connection();
  const data = await getStockData(getDb());
  const { groups, errors } = shoppingList(data);
  const name = (id: number) => data.items.find((i) => i.id === id)?.name ?? "?";
  return (
    <Page className="mx-auto max-w-3xl print:max-w-none">
      <PageHeader
        title="Lista della spesa"
        description={`Cerapersa · ${formatDate(new Date())}`}
        actions={<PrintButton />}
      />
      <section className="flex flex-col gap-3 text-sm">
        <h2 className="font-semibold">In programma</h2>
        {data.plan.length === 0 ? (
          <p className="text-muted-foreground">Nessuna produzione in programma.</p>
        ) : (
          PRODUCTION_KINDS.map((kind) => {
            const own = data.plan.filter((r) => r.kind === kind);
            if (own.length === 0) return null;
            return (
              <div key={kind}>
                <h3 className="font-medium">{KIND_TITLES[kind]}</h3>
                <ul className="list-inside list-disc">
                  {own.map((r) => (
                    <li key={r.id}>
                      {piecesLabel(kind, r.qty)} · {name(r.fragrance_id)}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </section>
      {data.plan.length > 0 ? <ShoppingView groups={groups} errors={errors} print /> : null}
      <Link href="/lista-spesa" className="text-sm underline underline-offset-2 print:hidden">
        Torna alla lista
      </Link>
    </Page>
  );
}
```

- [ ] **Step 5: Lint, tipi, test**

Run: `npx prettier --write "src/app/(cassa)/lista-spesa" && npm run lint && npm run typecheck && npm test > /tmp/t8.log 2>&1; echo exit=$?; grep -E "Tests " /tmp/t8.log`
Expected: tutto verde (exit=0).

- [ ] **Step 6: Commit**

```bash
git add "src/app/(cassa)/lista-spesa" && git commit -m "Step 44: Lista della spesa con Prodotta e versione da stampare"
```

---

### Task 9: Verifiche, prova in anteprima, TODO

- [ ] **Step 1: Controlli completi**

Run: `npm run lint && npm run typecheck && npm test && npm run format:check && npm run cf:size`
Expected:

- tutto verde;
- `format:check` può segnalare solo i file in `.superpowers/` (ignorati da git);
- annota il valore di `cf:size`.

- [ ] **Step 2: Prova in anteprima locale**

1. Crea l'utente temporaneo `verifica` nel D1 locale, con l'hash da `scripts/password-hash.mjs`.
2. Avvia `npx opennextjs-cloudflare preview --port 8799`. Non avviare un secondo `next dev`.
3. Negli screenshot aspetta che `.boot-splash` sparisca.
4. Prova a 1440 e a 390 px:
   - **Magazzino**:
     - tre gruppi, 45 fragranze locali;
     - ricerca e filtro Spray;
     - Arrivati "12,5" su un elemento, poi Correggi per tornare al valore di prima;
     - Arrivati "0" rifiutato;
     - nuovo elemento con un nome già usato: errore;
     - una fragranza usata nella formula o nella produzione non mostra "Elimina".
   - **Produzione candele**:
     - il menu della fragranza propone solo candele ed entrambi;
     - 6 pezzi mostrano serve, hai e manca;
     - "Aggiungi" due volte somma i pezzi;
     - "Cosa puoi realizzare" dice chi limita;
     - la formula si apre, si modifica una quantità, si salva e poi si rimette com'era.
   - **Produzione spray**: come sopra, in breve.
   - **Lista della spesa**:
     - gruppi Candele e Spray;
     - "Da comprare" con serve, hai e manca;
     - "Prodotta" su una riga che non basta: messaggio, magazzino invariato;
     - con Correggi metti abbastanza materia, poi "Prodotta": magazzino scalato e riga tolta;
     - riporta le giacenze ai valori di prima con Correggi;
     - "Svuota produzione";
     - stampa in anteprima di stampa.
   - **Rimandi**: `/margini`, `/fragranze`, `/produzione` e `/produzione/lista` portano alle pagine nuove.
5. Chiudi l'anteprima.
6. Nel D1 locale:
   - `DELETE FROM users WHERE username='verifica'`;
   - controlla che `stock_plan` sia vuota e che le giacenze toccate siano tornate quelle di prima.

- [ ] **Step 3: TODO**

In `TODO.md`, Step 44, spunta queste voci:

- "Piano di implementazione";
- "Ramo separato: …";
- "Verifiche e prova in anteprima…", aggiungendo il valore del worker.

Lascia aperta la voce "Online: …".

- [ ] **Step 4: Commit**

```bash
npm run format:check >/dev/null; npm test >/dev/null && git add TODO.md && git commit -m "Step 44: verifiche e TODO (worker <valore> MiB)"
```

- [ ] **Step 5: Messa online** (dopo la revisione finale del ramo)

1. **Controlli in sola lettura** sul D1 online. Devono essere vuoti:
   - `SELECT a.name FROM fragrances a JOIN cost_items b ON b.name = a.name COLLATE NOCASE AND b.category <> 'fragranza'`;
   - `SELECT name, COUNT(*) c FROM cost_items WHERE category <> 'fragranza' GROUP BY name COLLATE NOCASE HAVING c > 1`.
2. **Controlli sui prodotti**: `SELECT kind, COUNT(*) FROM cost_products GROUP BY kind` deve dare un solo `candela` e un solo `spray`.
3. **Merge** su `main`.
4. **Migrazione**: `npm run db:migrate:remote`. Poi controlla i conteggi di `stock_items` e `stock_formula_lines`.
5. **Push**, che avvia il deploy automatico.
6. **Storico**: lo step passa in STORICO.md.
