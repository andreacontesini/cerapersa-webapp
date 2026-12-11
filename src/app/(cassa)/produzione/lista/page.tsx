import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { planSummary } from "@/lib/production-plan";
import { getProductionPageData } from "@/lib/production-repo";
import { formatDate } from "@/lib/time";
import { PlanSummaryView } from "../plan-summary-view";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Da ordinare" };

/** Piano salvato e cose da ordinare, da stampare o salvare in PDF. */
export default async function ListaPage() {
  await connection();
  const data = await getProductionPageData(getDb());
  const summary = planSummary(data.plan, data);
  const productName = (id: number) =>
    data.products.find((p) => p.id === id)?.name ?? "Prodotto eliminato";
  const fragranceName = (id: number | null) =>
    id === null ? null : (data.fragrances.find((f) => f.id === id)?.name ?? null);

  return (
    <Page className="mx-auto max-w-3xl print:max-w-none">
      <PageHeader
        title="Da ordinare"
        description={`Cerapersa · ${formatDate(new Date())}`}
        actions={<PrintButton />}
      />
      <section className="flex flex-col gap-1 text-sm">
        <h2 className="font-semibold">Da produrre</h2>
        {data.plan.length > 0 ? (
          <ul className="list-inside list-disc">
            {data.plan.map((r) => (
              <li key={r.id}>
                {r.qty} × {productName(r.product_id)}
                {fragranceName(r.fragrance_id) ? ` · ${fragranceName(r.fragrance_id)}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Il piano è vuoto: torna alla pagina Produzione.</p>
        )}
      </section>
      <PlanSummaryView summary={summary} print />
      <Link href="/produzione#piano" className="text-sm underline underline-offset-2 print:hidden">
        Torna al piano
      </Link>
    </Page>
  );
}
