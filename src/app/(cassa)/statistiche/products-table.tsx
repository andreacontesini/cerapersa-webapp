"use client";

import { useState } from "react";
import { CATEGORIES, type CategoryKey, type ProductSale } from "@/lib/product-stats";
import { cn } from "@/lib/utils";
import { CATEGORY_COLOR, Segmented, Swatch } from "./stats-charts";

interface Row {
  key: string;
  product: string;
  category: CategoryKey;
  total: number;
}

type SortKey = "total" | "name";

const categoryLabel = (k: CategoryKey) => CATEGORIES.find((c) => c.key === k)?.label ?? "";

function SortHeader({
  k,
  sort,
  onSort,
  className,
  children,
}: {
  k: SortKey;
  sort: SortKey;
  onSort: (k: SortKey) => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <th
      scope="col"
      aria-sort={sort === k ? (k === "name" ? "ascending" : "descending") : "none"}
      className={cn("py-3 font-normal", className)}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "rounded-sm tabular-nums outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
          sort === k && "font-medium text-foreground",
        )}
      >
        {children}
        {sort === k && k !== "name" ? " ↓" : ""}
      </button>
    </th>
  );
}

/**
 * Tutti i prodotti venduti: mercatini (in cassa e d'archivio), vendite dirette e negozio online.
 * Filtri per anno (di partenza quello in corso) e categoria (di partenza le candele); pezzi e
 * quota sul totale filtrato. Ordinamento per pezzi o per nome dalle intestazioni.
 */
export function ProductsTable({
  products,
  currentYear,
}: {
  products: ProductSale[];
  currentYear: number;
}) {
  const years = [...new Set(products.map((p) => p.year))].sort((a, b) => a - b);
  const presentCats = CATEGORIES.filter((c) => products.some((p) => p.category === c.key));
  const [year, setYear] = useState<number | null>(
    years.includes(currentYear) ? currentYear : (years.at(-1) ?? null),
  );
  const [category, setCategory] = useState<CategoryKey | null>(
    presentCats.some((c) => c.key === "candele") ? "candele" : null,
  );
  const [sort, setSort] = useState<SortKey>("total");

  const rows = new Map<string, Row>();
  for (const p of products) {
    if (category !== null && p.category !== category) continue;
    if (year !== null && p.year !== year) continue;
    const key = `${p.category}|${p.product.toLowerCase()}`;
    const r = rows.get(key) ?? {
      key,
      product: p.product,
      category: p.category,
      total: 0,
    };
    r.total += p.qty;
    rows.set(key, r);
  }
  const list = [...rows.values()];
  list.sort((a, b) =>
    sort === "name"
      ? a.product.localeCompare(b.product, "it")
      : b.total - a.total || a.product.localeCompare(b.product, "it"),
  );
  const max = Math.max(1, ...list.map((r) => r.total));
  const total = list.reduce((s, r) => s + r.total, 0);
  // Stesso nome in due categorie (es. Palo Santo candela e spray): si aggiunge la categoria
  const names = new Map<string, number>();
  for (const r of list) {
    const n = r.product.toLowerCase();
    names.set(n, (names.get(n) ?? 0) + 1);
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-semibold">Prodotti venduti</h2>
        <p className="text-xs text-muted-foreground">
          Pezzi dei mercatini, delle vendite dirette e del negozio online (ordini rimborsati
          esclusi). Nei mercatini d&apos;archivio mancano i pezzi annotati senza nome.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Anno"
          value={year}
          onChange={setYear}
          choices={[
            ...[...years].reverse().map((y) => ({ value: y, label: String(y) })),
            { value: null, label: "Tutti" },
          ]}
        />
        {presentCats.length > 1 ? (
          <Segmented
            label="Categoria"
            value={category}
            onChange={setCategory}
            choices={[
              ...presentCats.map((c) => ({ value: c.key, label: c.label })),
              { value: null, label: "Tutte" },
            ]}
          />
        ) : null}
      </div>
      <div className="overflow-hidden rounded-lg border border-linea bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-xs text-muted-foreground">
              <SortHeader k="name" sort={sort} onSort={setSort} className="pl-4">
                Prodotto ({list.length})
              </SortHeader>
              <th scope="col" className="w-16 py-3 text-right font-normal">
                Quota
              </th>
              <SortHeader
                k="total"
                sort={sort}
                onSort={setSort}
                className="w-20 pr-4 text-right whitespace-nowrap"
              >
                Pezzi
              </SortHeader>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {list.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-4 pl-4 text-sm text-muted-foreground">
                  Nessun pezzo venduto con questi filtri.
                </td>
              </tr>
            ) : null}
            {list.map((r) => (
              <tr key={r.key}>
                <td className="py-2 pl-4">
                  <span className="flex items-center gap-2">
                    <Swatch color={CATEGORY_COLOR[r.category]} className="size-2 rounded-full" />
                    <span className="min-w-0 truncate">
                      {r.product}
                      {(names.get(r.product.toLowerCase()) ?? 0) > 1 ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · {categoryLabel(r.category).toLowerCase()}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  {/* Rispetto al prodotto più venduto: barra sottile sotto il nome */}
                  <span
                    aria-hidden
                    className="mt-1.5 ml-4 block h-1 rounded-full"
                    style={{
                      width: `calc((100% - 1rem) * ${r.total / max})`,
                      minWidth: 2,
                      background: CATEGORY_COLOR[r.category],
                      opacity: 0.35,
                    }}
                  />
                </td>
                <td className="py-2 text-right text-muted-foreground tabular-nums">
                  {Math.round((r.total / Math.max(1, total)) * 100)}%
                </td>
                <td className="py-2 pr-4 text-right font-medium tabular-nums">{r.total}</td>
              </tr>
            ))}
          </tbody>
          {list.length > 0 ? (
            <tfoot>
              <tr className="border-t border-linea text-xs">
                <th scope="row" className="py-2.5 pl-4 text-left font-medium">
                  Totale pezzi
                </th>
                <td />
                <td className="py-2.5 pr-4 text-right font-semibold tabular-nums">{total}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </section>
  );
}
