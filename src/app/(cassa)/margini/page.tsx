import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { analyzeProduct } from "@/lib/costs";
import { getCostData } from "@/lib/costs-repo";
import { getDb } from "@/lib/db/server";
import { CostItems } from "./cost-items";
import { CostSettingsForm } from "./cost-settings";
import { ProductCard } from "./product-card";

export const metadata: Metadata = { title: "Margini" };

/**
 * Margini per tipo di prodotto (ex Costi): costo di un pezzo, guadagno e prezzo consigliato.
 * Costi scritti a mano qui, quantità dalle formule di Produzione (Step 43).
 * Solo calcoli: nessun legame con le vendite né con WooCommerce.
 */
export default async function MarginiPage() {
  await connection();
  const { items, products, recipe, settings } = await getCostData(getDb());
  const analyses = products.map((p) => analyzeProduct(p, recipe, items, settings));
  const usedIds = [...new Set(recipe.flatMap((l) => (l.item_id !== null ? [l.item_id] : [])))];

  return (
    <Page>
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

      <Section title="Prodotti">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {analyses.map((a) => (
            <ProductCard
              key={a.product.id}
              analysis={a}
              margins={{ target: settings.target_margin_pct, promo: settings.promo_margin_pct }}
              regime={settings.regime}
            />
          ))}
          {analyses.length === 0 ? (
            <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
              Nessun prodotto: crea le formule in{" "}
              <Link href="/produzione#formule" className="underline underline-offset-2">
                Produzione
              </Link>
              .
            </p>
          ) : null}
        </div>
      </Section>

      <CostSettingsForm settings={settings} />
    </Page>
  );
}
