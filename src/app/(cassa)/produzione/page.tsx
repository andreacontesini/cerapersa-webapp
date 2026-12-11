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
