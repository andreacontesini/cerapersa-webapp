import Link from "next/link";
import { connection } from "next/server";
import { DesktopOnly } from "@/components/layout/desktop-only";
import { RefreshOnFocus } from "@/components/layout/refresh-on-focus";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { KIND_TITLES, type ProductionKind } from "@/lib/stock";
import { canMake } from "@/lib/stock-production";
import { getStockData } from "@/lib/stock-repo";
import { Calculator } from "./calculator";
import { CanMake } from "./can-make";
import { FormulaEditor } from "./formula-editor";

/** Produzione di candele o spray (Step 44): calcolatore, cosa puoi realizzare, formula. */
export async function ProductionPage({ kind }: { kind: ProductionKind }) {
  await connection();
  const data = await getStockData(getDb());
  const { rows, leftovers } = canMake(kind, data);
  const inPlan = data.plan.filter((r) => r.kind === kind).length;
  return (
    <DesktopOnly>
      <RefreshOnFocus />
      <Page>
        <PageHeader
          title={`Produzione ${KIND_TITLES[kind].toLowerCase()}`}
          description={
            <>
              Scegli fragranza e pezzi: vedi cosa serve e lo aggiungi alla produzione. La produzione
              e cosa comprare sono nella{" "}
              <Link href="/lista-spesa" className="underline underline-offset-2">
                Lista della spesa
              </Link>
              {inPlan > 0
                ? ` (${inPlan} ${inPlan === 1 ? "riga" : "righe"} di ${KIND_TITLES[kind].toLowerCase()})`
                : ""}
              .
            </>
          }
        />
        <Section id="calcolatore" title="Calcolatore">
          <Calculator kind={kind} data={data} />
        </Section>
        <Section
          id="realizzabili"
          title="Cosa puoi realizzare"
          description="Con tutto quello che hai in magazzino, secondo la formula."
        >
          <CanMake kind={kind} rows={rows} leftovers={leftovers} />
        </Section>
        <details id="formula" className="rounded-lg border border-linea bg-card">
          <summary className="cursor-pointer px-4 py-3 font-semibold">Formula</summary>
          <div className="border-t border-linea p-4">
            <FormulaEditor kind={kind} data={data} />
          </div>
        </details>
      </Page>
    </DesktopOnly>
  );
}
