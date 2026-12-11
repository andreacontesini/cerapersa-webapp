import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DesktopOnly } from "@/components/layout/desktop-only";
import { RefreshOnFocus } from "@/components/layout/refresh-on-focus";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { KIND_TITLES, piecesLabel, PRODUCTION_KINDS } from "@/lib/stock";
import { shoppingList } from "@/lib/stock-production";
import { getStockData } from "@/lib/stock-repo";
import { formatDate } from "@/lib/time";
import { ShoppingView } from "../shopping-view";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Lista della spesa" };

/** Produzione e cose da comprare, da stampare o salvare in PDF. */
export default async function StampaListaPage() {
  await connection();
  const data = await getStockData(getDb());
  const { groups, errors } = shoppingList(data);
  const name = (id: number) => data.items.find((i) => i.id === id)?.name ?? "?";
  return (
    <DesktopOnly>
      <RefreshOnFocus />
      <Page className="mx-auto max-w-3xl print:max-w-none">
        <PageHeader
          title="Lista della spesa"
          description={`Cerapersa · ${formatDate(new Date())}`}
          actions={<PrintButton />}
        />
        <section className="flex flex-col gap-3 text-sm">
          <h2 className="font-semibold">In programma</h2>
          {data.plan.length === 0 ? (
            <p className="text-muted-foreground">Nessuna produzione in programma.</p>
          ) : (
            PRODUCTION_KINDS.map((kind) => {
              const own = data.plan.filter((r) => r.kind === kind);
              if (own.length === 0) return null;
              return (
                <div key={kind}>
                  <h3 className="font-medium">{KIND_TITLES[kind]}</h3>
                  <ul className="list-inside list-disc">
                    {own.map((r) => (
                      <li key={r.id}>
                        {piecesLabel(kind, r.qty)} · {name(r.fragrance_id)}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>
        {data.plan.length > 0 ? <ShoppingView groups={groups} errors={errors} print /> : null}
        <Link href="/lista-spesa" className="text-sm underline underline-offset-2 print:hidden">
          Torna alla lista
        </Link>
      </Page>
    </DesktopOnly>
  );
}
