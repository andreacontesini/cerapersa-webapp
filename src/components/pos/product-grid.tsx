"use client";

import { Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { PosProduct } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { ProductTile } from "./product-tile";

const ALL = "__tutti";
const categoryOf = (p: PosProduct) => p.categories[0]?.name ?? "Altri prodotti";
const normalize = (s: string) =>
  s
    .toLocaleLowerCase("it")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

export function ProductGrid({
  products,
  inCart,
  onAdd,
  direct = false,
  reserved = {},
}: {
  products: PosProduct[];
  /** Vendita diretta: pezzi prenotati per prodotto */
  reserved?: Record<number, number>;
  inCart: Record<number, number>;
  onAdd: (p: PosProduct) => void;
  /** Vendita diretta: pezzi in magazzino invece che al banco */
  direct?: boolean;
}) {
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const categories = useMemo(() => [...new Set(products.map(categoryOf))], [products]);
  const available = (p: PosProduct) =>
    p.eventStock === null || p.eventStock - (inCart[p.id] ?? 0) > 0;

  const q = normalize(query.trim());
  const visible = products.filter(
    (p) =>
      (category === ALL || categoryOf(p) === category) &&
      (!q || normalize(p.name).includes(q)) &&
      (showAll || q || p.eventStock === null || p.eventStock > 0 || (inCart[p.id] ?? 0) > 0),
  );
  const hidden = products.filter((p) => p.eventStock === 0 && !(inCart[p.id] ?? 0)).length;
  const groups = Map.groupBy(visible, categoryOf);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full md:max-w-64">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Invio con un solo risultato disponibile: lo aggiunge al carrello
              if (e.key === "Enter") {
                const candidates = visible.filter(available);
                if (candidates.length === 1) {
                  onAdd(candidates[0]);
                  setQuery("");
                }
              }
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="Cerca prodotto"
            aria-label="Cerca prodotto"
            className="pl-9 max-md:h-11"
          />
        </div>
        {/* Telefono: categorie su una riga che scorre di lato */}
        <div
          role="tablist"
          aria-label="Categorie"
          className="-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 max-md:[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
        >
          {[ALL, ...categories].map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={category === c}
              onClick={() => setCategory(c)}
              className={cn(
                "h-8 shrink-0 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-md:h-10",
                category === c
                  ? "bg-antracite text-crema shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(59_55_56/0.25)]"
                  : "text-muted-foreground hover:bg-black/[0.045] hover:text-foreground",
              )}
            >
              {c === ALL ? "Tutti" : c}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">
          {q
            ? `Nessun prodotto corrisponde a "${query.trim()}".`
            : direct
              ? "Nessun prodotto disponibile."
              : "Nessun prodotto al banco: carica i pezzi dalla pagina Carico."}
        </p>
      ) : (
        [...groups].map(([cat, items]) => (
          <section key={cat} className="flex flex-col gap-2">
            {category === ALL ? (
              <h2 className="text-xs font-medium text-muted-foreground">{cat}</h2>
            ) : null}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2">
              {items.map((p) => (
                <ProductTile
                  key={p.id}
                  name={p.name}
                  priceCents={p.priceCents}
                  regularPriceCents={p.regularPriceCents}
                  onSale={p.onSale}
                  eventStock={p.eventStock}
                  inCart={inCart[p.id] ?? 0}
                  onSelect={() => onAdd(p)}
                  productUrl={p.productUrl}
                  direct={direct}
                  reserved={reserved[p.id] ?? 0}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {hidden > 0 && !q ? (
        <label className="flex min-h-10 cursor-pointer items-center gap-2 self-start text-xs text-muted-foreground md:min-h-0">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(e) => setShowAll(e.target.checked)}
            className="size-3.5 accent-antracite"
          />
          {direct ? "Mostra anche i prodotti esauriti" : "Mostra anche i prodotti non al banco"} (
          {hidden})
        </label>
      ) : null}
    </div>
  );
}
