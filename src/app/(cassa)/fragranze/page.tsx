import type { Metadata } from "next";
import { connection } from "next/server";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { listFragrances } from "@/lib/fragrances-repo";
import { FragranceList } from "./fragrance-list";

export const metadata: Metadata = { title: "Fragranze" };

/** Archivio delle fragranze (Step 43): nome in cassa, nome originale, fornitore, uso, giacenza. */
export default async function FragranzePage() {
  await connection();
  const fragrances = await listFragrances(getDb());
  const total = fragrances.reduce((s, f) => s + Math.max(0, f.stock_g), 0);
  return (
    <Page>
      <PageHeader
        title="Fragranze"
        description="Le fragranze che usi, con il fornitore e quanta ne hai in casa. I grammi si salvano da soli e servono a Produzione per dirti cosa manca e cosa puoi fare."
      />
      <Section
        id="archivio"
        title={`Archivio (${fragrances.length})`}
        description={`In casa: ${Math.round(total).toLocaleString("it-IT")} g in tutto.`}
      >
        <FragranceList fragrances={fragrances} />
      </Section>
    </Page>
  );
}
