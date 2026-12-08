import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Page, PageHeader, Section } from "@/components/layout/page";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { eventBalance, giftsGiven, listExpenses, productsSold } from "@/lib/expenses-repo";
import { formatEuro } from "@/lib/money";
import { getEvent } from "@/lib/events-repo";
import { listSales } from "@/lib/sales-repo";
import { NO_EVENT_PAGE } from "@/lib/start-page";
import { formatEventDate } from "@/lib/time";
import { EventSummary } from "./event-summary";
import { SalesList } from "./sales-list";

export const metadata: Metadata = { title: "Vendite evento" };

export default async function VenditePage({ searchParams }: PageProps<"/vendite">) {
  await connection();
  const { evento } = await searchParams;
  const db = getDb();
  const { event: active } = await getCatalog();

  // Riepilogo di un evento concluso (dalla pagina Eventi), in sola lettura
  const past = typeof evento === "string" ? await getEvent(db, evento) : null;
  const shown =
    past && past.status === "closed"
      ? { id: past.id, name: past.name, date: past.date, readOnly: true }
      : active.status === "active"
        ? { ...active.event, readOnly: false }
        : null;

  // Né evento attivo né riepilogo di un evento concluso: si parte dalla pagina Eventi (le vendite
  // dirette si vedono ed eliminano dalle Statistiche)
  if (!shown) redirect(NO_EVENT_PAGE);

  const [sales, expenses] = await Promise.all([
    listSales(db, shown.id),
    listExpenses(db, shown.id),
  ]);
  const sold = productsSold(sales);
  const balance = eventBalance(
    sales.map((s) => s.sale),
    expenses,
  );

  return (
    <Page className="max-w-6xl">
      <PageHeader
        title={`${shown.readOnly ? "Riepilogo di" : "Vendite di"} ${shown.name}`}
        description={
          <span className="inline-block first-letter:uppercase">
            {formatEventDate(shown.date)}
            {shown.readOnly ? ", evento concluso" : ""}
          </span>
        }
        actions={
          // File Excel da salvare su Drive: si apre come Google Fogli
          <Button
            variant="outline"
            size="sm"
            className="self-start max-sm:h-10"
            render={<a href={`/api/events/${encodeURIComponent(shown.id)}/export`} download />}
            nativeButton={false}
            title="Riepilogo, prodotti venduti e vendite in un file da aprire con Google Fogli o Excel"
          >
            <Download aria-hidden />
            Scarica Excel
          </Button>
        }
      />

      <EventSummary
        balance={balance}
        gifts={giftsGiven(sales)}
        expenses={expenses}
        readOnly={shown.readOnly}
      />

      <SoldTable sold={sold} />

      <Section id="elenco-vendite" title="Vendite">
        <SalesList sales={sales} readOnly={shown.readOnly} />
      </Section>
    </Page>
  );
}

/** Prodotti venduti: pezzi e incasso per prodotto. */
function SoldTable({ sold }: { sold: ReturnType<typeof productsSold> }) {
  if (sold.length === 0) return null;
  return (
    <Section id="prodotti-venduti" title="Prodotti venduti">
      <div className="overflow-x-auto rounded-lg border border-linea bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pl-4 font-normal">
                Prodotto
              </th>
              <th scope="col" className="w-14 py-2 text-right font-normal md:w-24">
                Pezzi
              </th>
              <th scope="col" className="w-24 py-2 pr-4 text-right font-normal md:w-32">
                Incassato
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {sold.map((p) => (
              <tr key={p.productId}>
                <td className="py-2.5 pr-2 pl-4">{p.name}</td>
                <td className="py-2.5 text-right tabular-nums">{p.qty}</td>
                <td className="py-2.5 pr-4 text-right tabular-nums">{formatEuro(p.totalCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-linea font-semibold">
              <td className="py-2 pl-4">Totale</td>
              <td className="py-2 text-right tabular-nums">
                {sold.reduce((a, p) => a + p.qty, 0)}
              </td>
              <td className="py-2 pr-4 text-right tabular-nums">
                {formatEuro(sold.reduce((a, p) => a + p.totalCents, 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Section>
  );
}
