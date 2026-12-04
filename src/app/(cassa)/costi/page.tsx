import type { Metadata } from "next";
import { connection } from "next/server";
import { analyzeProduct } from "@/lib/costs";
import { getCostData } from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";
import { CostItems } from "./cost-items";
import { CostSettingsForm } from "./cost-settings";
import { NewProduct, ProductCard } from "./product-card";

export const metadata: Metadata = { title: "Costi" };

/**
 * Costi di produzione per tipo di prodotto: quanto rende ogni pezzo e a che prezzo conviene
 * venderlo. Solo calcoli: nessun legame con le vendite né con WooCommerce.
 */
export default async function CostiPage() {
  await connection();
  const { items, products, recipe, settings } = await getCostData(getDb());
  const analyses = products.map((p) => analyzeProduct(p, recipe, items, settings));
  const usedIds = [...new Set(recipe.map((r) => r.item_id))];

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Costi</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Costo di produzione di un pezzo, guadagno e margine sul prezzo di vendita. Importi IVA
          inclusa; spedizioni dei fornitori, etichette e commissioni escluse. Cambiando il prezzo di
          una voce i conti si aggiornano: i prezzi del negozio non vengono toccati.
        </p>
      </header>

      <section aria-label="Prodotti" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {analyses.map((a) => (
          <ProductCard
            key={a.product.id}
            analysis={a}
            items={items}
            margins={{ target: settings.target_margin_pct, promo: settings.promo_margin_pct }}
            regime={settings.regime}
          />
        ))}
        <NewProduct items={items} />
      </section>

      <section aria-labelledby="voci" className="flex flex-col gap-3">
        <h2 id="voci" className="text-lg font-semibold">
          Voci di costo
        </h2>
        <CostItems items={items} usedIds={usedIds} />
      </section>

      <CostSettingsForm settings={settings} />
    </div>
  );
}
