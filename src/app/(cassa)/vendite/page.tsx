import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { eventBalance, giftsGiven, listExpenses, productsSold } from "@/lib/expenses-repo";
import { formatEuro } from "@/lib/money";
import { getEvent } from "@/lib/events-repo";
import { directSaleYears, listDirectSales, listSales } from "@/lib/sales-repo";
import { formatEventDate, isoDateInRome } from "@/lib/time";
import { cn } from "@/lib/utils";
import { EventSummary } from "./event-summary";
import { SalesList } from "./sales-list";

export const metadata: Metadata = { title: "Vendite" };

export default async function VenditePage({ searchParams }: PageProps<"/vendite">) {
  await connection();
  const { evento, anno } = await searchParams;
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

  // Né evento attivo né riepilogo di un evento concluso: le vendite dirette dell'anno
  if (!shown) {
    const thisYear = Number(isoDateInRome().slice(0, 4));
    const y = typeof anno === "string" && /^\d{4}$/.test(anno) ? Number(anno) : thisYear;
    return <DirectSales year={y >= 2020 && y <= thisYear ? y : thisYear} />;
  }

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
    <div className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">
            {shown.readOnly ? "Riepilogo di" : "Vendite di"} {shown.name}
          </h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {formatEventDate(shown.date)}
            {shown.readOnly ? ", evento concluso" : ""}
          </p>
        </div>
        {/* File Excel da salvare su Drive: si apre come Google Fogli */}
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
      </header>

      <EventSummary
        balance={balance}
        gifts={giftsGiven(sales)}
        expenses={expenses}
        readOnly={shown.readOnly}
      />

      <SoldTable sold={sold} />

      <section aria-labelledby="elenco-vendite" className="flex flex-col gap-2">
        <h2 id="elenco-vendite" className="text-sm font-semibold">
          Vendite
        </h2>
        <SalesList sales={sales} readOnly={shown.readOnly} />
      </section>
    </div>
  );
}

/** Prodotti venduti: pezzi e incasso per prodotto. */
function SoldTable({ sold }: { sold: ReturnType<typeof productsSold> }) {
  if (sold.length === 0) return null;
  return (
    <section aria-labelledby="prodotti-venduti" className="flex flex-col gap-2">
      <h2 id="prodotti-venduti" className="text-sm font-semibold">
        Prodotti venduti
      </h2>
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
                <td className="py-2 pr-2 pl-4">{p.name}</td>
                <td className="py-2 text-right tabular-nums">{p.qty}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{formatEuro(p.totalCents)}</td>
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
    </section>
  );
}

/** Senza evento attivo: le vendite dirette di un anno (Step 34). */
async function DirectSales({ year }: { year: number }) {
  const db = getDb();
  const [sales, years] = await Promise.all([listDirectSales(db, year), directSaleYears(db)]);
  const thisYear = Number(isoDateInRome().slice(0, 4));
  const allYears = [...new Set([thisYear, year, ...years])].sort((a, b) => b - a);
  const balance = eventBalance(
    sales.map((s) => s.sale),
    [],
  );
  const sold = productsSold(sales);
  const totals = [
    { label: "Contanti", cents: balance.cash },
    { label: "SumUp", cents: balance.sumup },
    { label: "PayPal", cents: balance.paypal },
  ];

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Vendite dirette {year}</h1>
          <p className="text-sm text-muted-foreground">
            Vendite fatte in cassa a mercatino spento, fuori da mercatini e sito.
          </p>
        </div>
        {allYears.length > 1 ? (
          <nav aria-label="Anno" className="flex flex-wrap gap-1.5">
            {allYears.map((y) => (
              <Link
                key={y}
                href={y === thisYear ? "/vendite" : `/vendite?anno=${y}`}
                aria-current={y === year ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center rounded-full border border-linea px-3.5 text-sm tabular-nums md:h-8",
                  y === year
                    ? "border-antracite bg-antracite text-crema"
                    : "bg-card hover:bg-muted",
                )}
              >
                {y}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      <section aria-label="Riepilogo" className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <div className="col-span-2 rounded-lg border border-linea bg-card p-3 md:col-span-1">
          <p className="text-xs text-muted-foreground">Incassato</p>
          <p className="text-xl font-semibold tabular-nums">{formatEuro(balance.income)}</p>
        </div>
        <div className="rounded-lg border border-linea bg-card p-3">
          <p className="text-xs text-muted-foreground">Vendite</p>
          <p className="text-xl font-semibold tabular-nums">
            {balance.salesCount}
            {balance.cancelledCount > 0 ? (
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                + {balance.cancelledCount} annullate
              </span>
            ) : null}
          </p>
        </div>
        {totals.map((t) => (
          <div key={t.label} className="rounded-lg border border-linea bg-card p-3">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className="text-xl font-semibold tabular-nums">{formatEuro(t.cents)}</p>
          </div>
        ))}
      </section>

      <SoldTable sold={sold} />

      <section aria-labelledby="elenco-vendite" className="flex flex-col gap-2">
        <h2 id="elenco-vendite" className="text-sm font-semibold">
          Vendite
        </h2>
        <SalesList sales={sales} direct />
      </section>
    </div>
  );
}
