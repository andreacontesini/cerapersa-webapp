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
 * Margini per tipo di prodotto (ex Costi): costo di un pezzo, guadagno e prezzo consigliato.
 * Materie prime e formule si gestiscono in Produzione; per la fragranza si usa la media delle
 * fragranze. Solo calcoli: nessun legame con le vendite né con WooCommerce.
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
            prezzi d&apos;acquisto e formule si cambiano in{" "}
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
        {analyses.length === 0 ? (
          <p className="rounded-lg border border-linea bg-card px-4 py-3 text-sm text-muted-foreground">
            Nessun prodotto: crea le formule in{" "}
            <Link href="/produzione#formule" className="underline underline-offset-2">
              Produzione
            </Link>
            .
          </p>
        ) : null}
      </section>

      <CostSettingsForm settings={settings} />
    </Page>
  );
}
