import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog-cache";
import { getDb } from "@/lib/db/server";
import { formatEuro } from "@/lib/money";
import { listSales } from "@/lib/sales-repo";
import { formatEventDate } from "@/lib/time";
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

  const sales = await listSales(getDb(), event.event.id);
  const valid = sales.filter((s) => s.sale.status === "completed");
  const total = valid.reduce((a, s) => a + s.sale.total_cents, 0);
  const cash = valid
    .filter((s) => s.sale.payment === "contanti")
    .reduce((a, s) => a + s.sale.total_cents, 0);
  const cancelled = sales.length - valid.length;

  return (
    <div className="flex max-w-5xl flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Vendite di {event.event.name}</h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {formatEventDate(event.event.date)}
          </p>
        </div>
        <dl className="flex gap-6 text-right">
          <div>
            <dt className="text-xs text-muted-foreground">Vendite</dt>
            <dd className="text-lg font-semibold">
              {valid.length}
              {cancelled > 0 ? (
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  +{cancelled} {cancelled === 1 ? "annullata" : "annullate"}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Contanti / SumUp</dt>
            <dd className="text-lg font-semibold">
              {formatEuro(cash)} <span className="font-normal text-muted-foreground">/</span>{" "}
              {formatEuro(total - cash)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Incassato</dt>
            <dd className="text-lg font-semibold">{formatEuro(total)}</dd>
          </div>
        </dl>
      </header>
      <SalesList sales={sales} />
    </div>
  );
}
