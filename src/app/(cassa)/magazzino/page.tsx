import type { Metadata } from "next";
import { connection } from "next/server";
import { DesktopOnly } from "@/components/layout/desktop-only";
import { RefreshOnFocus } from "@/components/layout/refresh-on-focus";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { getStockData } from "@/lib/stock-repo";
import { StockList } from "./stock-list";

export const metadata: Metadata = { title: "Magazzino" };

/** Magazzino unico (Step 44): giacenze, arrivi e correzioni; le produzioni pescano da qui. */
export default async function MagazzinoPage() {
  await connection();
  const { items, formula, plan } = await getStockData(getDb());
  const usedIds = [
    ...new Set([
      ...formula.flatMap((l) => (l.item_id !== null ? [l.item_id] : [])),
      ...plan.map((r) => r.fragrance_id),
    ]),
  ];
  return (
    <DesktopOnly>
      <RefreshOnFocus />
      <Page>
        <PageHeader
          title="Magazzino"
          description="Tutte le materie prime con quanto ne hai. Quando arriva merce scrivila in Arrivati; se un numero è sbagliato usa Correggi. Le produzioni di candele e spray pescano da qui."
        />
        <StockList items={items} usedIds={usedIds} />
      </Page>
    </DesktopOnly>
  );
}
