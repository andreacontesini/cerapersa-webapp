import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { eventBalance, listExpenses } from "@/lib/expenses-repo";
import { listSales } from "@/lib/sales-repo";
import { formatEventDate } from "@/lib/time";
import { EventSummary } from "./event-summary";
import { SalesList } from "./sales-list";

export const metadata: Metadata = { title: "Vendite" };

export default async function VenditePage() {
  await connection();
  const { event } = await getCatalog();
  if (event.status !== "active") {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-xl font-semibold">Vendite</h1>
        <p className="text-sm text-muted-foreground">
          Le vendite si vedono durante un evento attivo.
        </p>
        <div className="pt-2">
          <Button render={<Link href="/eventi" />} nativeButton={false}>
            Vai agli eventi
          </Button>
        </div>
      </div>
    );
  }

  const db = getDb();
  const [sales, expenses] = await Promise.all([
    listSales(db, event.event.id),
    listExpenses(db, event.event.id),
  ]);
  const balance = eventBalance(
    sales.map((s) => s.sale),
    expenses,
  );

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Vendite di {event.event.name}</h1>
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {formatEventDate(event.event.date)}
        </p>
      </header>

      <EventSummary balance={balance} expenses={expenses} />

      <section aria-labelledby="elenco-vendite" className="flex flex-col gap-2">
        <h2 id="elenco-vendite" className="text-sm font-semibold">
          Vendite
        </h2>
        <SalesList sales={sales} />
      </section>
    </div>
  );
}
