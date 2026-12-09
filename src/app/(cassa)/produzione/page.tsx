import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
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
import { GettingStarted } from "./getting-started";
import { MaterialsList } from "./materials-list";
import { MovementsLog } from "./movements-log";
import { OrderGrid } from "./order-grid";
import { ProducibleCards } from "./producible-cards";
import { ProductionPanel } from "./production-panel";
import { ShoppingListView } from "./shopping-list-view";

export const metadata: Metadata = { title: "Produzione" };

/**
 * Formule e ordini materie prime (Step 42): giacenze, pezzi realizzabili, produzione e lista
 * della spesa. Nessuna scrittura su WooCommerce: la giacenza del negozio resta com'è.
 */
export default async function ProduzionePage({ searchParams }: PageProps<"/produzione">) {
  await connection();
  const data = await getProductionData(getDb());
  const { piano } = await searchParams;
  const plan = decodePlan(typeof piano === "string" ? piano : undefined);
  const formulas = data.products
    .filter((p) => data.recipe.some((l) => l.product_id === p.id))
    .map((p) => ({ ...p, needsFragrance: needsFragrance(p.id, data.recipe) }));
  const fragrances = data.items
    .filter((i) => i.category === "fragranza")
    .sort((a, b) => a.name.localeCompare(b.name, "it"));
  // solo per nascondere "Elimina": il controllo vero è sul server
  const usedIds = [
    ...new Set([
      ...data.recipe.flatMap((l) => (l.item_id !== null ? [l.item_id] : [])),
      ...data.movements.filter((m) => m.production_id !== null).map((m) => m.item_id),
    ]),
  ];
  const list = shoppingList(plan, data.products, data.recipe, data.items);

  const empty = data.items.every((i) => i.stock_qty === 0);

  return (
    <Page>
      <PageHeader
        title="Produzione"
        description="Quanto puoi produrre con quello che hai e cosa ordinare. Le quantità delle formule sono arrotondate per eccesso."
      />
      {empty ? <GettingStarted /> : null}
      <Section
        id="producibile"
        title="Cosa posso produrre"
        description="Con le giacenze di oggi. Ogni numero vale da solo: le materie prime sono in comune."
      >
        <ProducibleCards rows={producibleTable(data.products, data.recipe, data.items)} />
        <ProductionPanel formulas={formulas} fragrances={fragrances} recent={data.productions} />
      </Section>
      <Section
        id="ordinare"
        title="Da ordinare"
        description="Scrivi quanti pezzi vuoi fare: sotto trovi cosa manca, in confezioni, per fornitore."
        actions={
          plan.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-10"
              nativeButton={false}
              render={<Link href={`/produzione/lista?piano=${encodePlan(plan)}`} />}
            >
              Scarica PDF
            </Button>
          ) : null
        }
      >
        <OrderGrid formulas={formulas} fragrances={fragrances} plan={plan} />
        {plan.length > 0 ? <ShoppingListView list={list} /> : null}
      </Section>
      <Section
        id="giacenze"
        title="Giacenze"
        description="Scrivi quanto hai: si salva da solo. Arrivato e Usato per altro aggiungono o tolgono."
      >
        <MaterialsList items={data.items} usedIds={usedIds} />
      </Section>
      <details id="formule" className="rounded-lg border border-linea bg-card">
        <summary className="cursor-pointer px-4 py-3 font-semibold">
          Formule ({formulas.length})
        </summary>
        <div className="border-t border-linea p-4">
          <Formulas products={data.products} recipe={data.recipe} items={data.items} />
        </div>
      </details>
      <MovementsLog rows={data.movements} />
    </Page>
  );
}
