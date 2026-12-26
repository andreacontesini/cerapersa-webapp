import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DesktopOnly } from "@/components/layout/desktop-only";
import { RefreshOnFocus } from "@/components/layout/refresh-on-focus";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { shoppingPdfData } from "@/lib/shopping-pdf-data";
import { shoppingList } from "@/lib/stock-production";
import { getStockData } from "@/lib/stock-repo";
import { formatLongDate, isoDateInRome } from "@/lib/time";
import { PdfButton } from "./pdf-button";
import { PlanList } from "./plan-list";
import { ShoppingView } from "./shopping-view";

export const metadata: Metadata = { title: "Lista della spesa" };

/** Produzione unica (Step 44): righe in programma con Prodotta, e cosa comprare. */
export default async function ListaSpesaPage() {
  await connection();
  const data = await getStockData(getDb());
  const { groups, errors } = shoppingList(data);
  const empty = data.plan.length === 0;
  const now = new Date();
  const pdf = empty ? null : shoppingPdfData(data, formatLongDate(now), isoDateInRome(now));

  return (
    <DesktopOnly
      phoneAction={
        pdf ? (
          <PdfButton
            data={pdf}
            label="Scarica la lista della spesa (PDF)"
            className="h-11 w-full"
          />
        ) : null
      }
    >
      <RefreshOnFocus />
      <Page>
        <PageHeader
          title="Lista della spesa"
          description="La produzione in programma, condivisa e salvata. Quando una riga è fatta premi Prodotta: il magazzino scala da solo."
          actions={pdf ? <PdfButton data={pdf} /> : null}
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
            description="Solo quello che manca per tutta la produzione in programma."
          >
            <ShoppingView groups={groups} errors={errors} />
          </Section>
        )}
      </Page>
    </DesktopOnly>
  );
}
