import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { decodePlan, encodePlan, shoppingList } from "@/lib/materials";
import { getProductionData } from "@/lib/materials-repo";
import { formatDate } from "@/lib/time";
import { ShoppingListView } from "../shopping-list-view";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Lista della spesa" };

/** Lista della spesa stampabile (o da salvare in PDF) per il piano nell'indirizzo. */
export default async function ListaSpesaPage({ searchParams }: PageProps<"/produzione/lista">) {
  await connection();
  const { piano } = await searchParams;
  const plan = decodePlan(typeof piano === "string" ? piano : undefined);
  const data = await getProductionData(getDb());
  const list = shoppingList(plan, data.products, data.recipe, data.items);
  const names = new Map(data.products.map((p) => [p.id, p.name]));
  const fragranceNames = new Map(data.items.map((i) => [i.id, i.name]));
  const planLines = plan.filter((l) => names.has(l.productId));

  return (
    <Page className="mx-auto max-w-3xl print:max-w-none">
      <PageHeader
        title="Lista della spesa"
        description={`Cerapersa · ${formatDate(new Date())}`}
        actions={<PrintButton />}
      />
      <section className="flex flex-col gap-1 text-sm">
        <h2 className="font-semibold">Da produrre</h2>
        {planLines.length > 0 ? (
          <ul className="list-inside list-disc">
            {planLines.map((l, i) => (
              <li key={i}>
                {l.qty} × {names.get(l.productId)}
                {l.fragranceId ? ` · ${fragranceNames.get(l.fragranceId) ?? "?"}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nessun piano: torna alla pagina Produzione.</p>
        )}
      </section>
      <ShoppingListView list={list} print />
      <Link
        href={planLines.length > 0 ? `/produzione?piano=${encodePlan(plan)}#piano` : "/produzione"}
        className="text-sm underline underline-offset-2 print:hidden"
      >
        Torna al piano
      </Link>
    </Page>
  );
}
