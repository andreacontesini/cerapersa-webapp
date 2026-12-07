import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getDb } from "@/lib/db/server";
import { backfillEventsFromSales, listEvents, totalsByEvent } from "@/lib/events-repo";
import { formatEuro } from "@/lib/money";
import { getOnlineStats, orderNetCents, type OnlineOrder } from "@/lib/online-stats";
import { listDirectSalesByYear, type SaleWithLines } from "@/lib/sales-repo";
import {
  buildStats,
  directSalesByYear,
  listArchive,
  type StatsExtra,
  type StatsYear,
} from "@/lib/stats";
import { formatEventDateShort, formatTime, isoDateInRome } from "@/lib/time";
import { cn } from "@/lib/utils";
import { DirectSalesRow, type DirectSaleView } from "./direct-sales-row";
import { OnlineOrdersRow, type OrderView } from "./online-orders-row";
import { OnlineRefresh } from "./online-refresh";
import { StatsCharts, type ChartYear } from "./stats-charts";

export const metadata: Metadata = { title: "Statistiche" };

const euro = (cents: number) => formatEuro(cents).replace("-", "−");
const markets = (n: number) => `${n} ${n === 1 ? "mercatino" : "mercatini"}`;

/**
 * Dati di tutti i mercatini e del negozio online: totale complessivo, grafici, totali per anno
 * con mercatini in cassa, archivio e negozio online.
 */
export default async function StatistichePage() {
  await connection();
  const db = getDb();
  await backfillEventsFromSales(db);
  const [events, totals, archive, online, direct, directSales] = await Promise.all([
    listEvents(db),
    totalsByEvent(db),
    listArchive(db),
    getOnlineStats(db),
    directSalesByYear(db),
    listDirectSalesByYear(db),
  ]);
  const stats = buildStats(events, totals, archive, online.years, direct);
  // Vendite dirette consegnate ma non ancora pagate (di tutti gli anni)
  const awaiting = Object.values(directSales)
    .flat()
    .filter(({ sale }) => sale.pay_later === 1 && sale.paid_at === null);
  const awaitingCents = awaiting.reduce((sum, { sale }) => sum + sale.total_cents, 0);
  const { overall } = stats;
  const archiveMarkets = overall.eventsCount - overall.appEventsCount;
  const updatedText =
    online.fetchedAt !== null
      ? `${formatEventDateShort(new Date(online.fetchedAt).toISOString().slice(0, 10))} alle ${formatTime(new Date(online.fetchedAt))}`
      : null;

  const chartYears: ChartYear[] = stats.years.map((y) => {
    const sum = (kind: StatsExtra["kind"]) =>
      y.extras.filter((x) => x.kind === kind).reduce((s, x) => s + x.gross, 0);
    return {
      year: y.year,
      cassa: y.events.reduce((s, e) => s + e.gross, 0),
      diretta: sum("direct"),
      archivio: sum("archive"),
      online: sum("online"),
      markets: y.eventsCount,
    };
  });

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Statistiche</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Lordo: vendite valide dopo gli sconti, annullate escluse; per il negozio online il totale
          effettivo degli ordini (dopo sconti e rimborsi, senza spedizioni), aggiornato ogni
          settimana. Netto: lordo meno le spese, solo per i mercatini in cassa.
        </p>
      </header>

      {awaiting.length > 0 ? (
        <section
          role="status"
          aria-label="Pagamenti in attesa"
          className="flex max-w-3xl flex-col gap-1 rounded-lg bg-ambra-chiara px-4 py-3 text-sm"
        >
          <p className="font-semibold text-ambra">
            {awaiting.length === 1
              ? "1 vendita diretta in attesa di pagamento"
              : `${awaiting.length} vendite dirette in attesa di pagamento`}{" "}
            · {euro(awaitingCents)}
          </p>
          <p>
            {awaiting
              .map(({ sale }) => {
                const who =
                  [sale.customer_first_name, sale.customer_last_name].filter(Boolean).join(" ") ||
                  sale.customer_email ||
                  `vendita n. ${sale.event_number}`;
                return `${who} (${formatEventDateShort(isoDateInRome(new Date(sale.created_at)))}, ${euro(sale.total_cents)})`;
              })
              .join(" · ")}
          </p>
          <p className="text-xs text-muted-foreground">
            Quando arriva il pagamento, tocca &ldquo;Pagamento ottenuto&rdquo; nella vendita, sotto
            &ldquo;Vendite dirette&rdquo; dell&apos;anno.
          </p>
        </section>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,48rem)_minmax(20rem,1fr)] lg:items-start">
        <section aria-label="Totale complessivo" className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1 rounded-lg border border-linea bg-card px-4 py-3">
            <span className="text-sm text-muted-foreground">Lordo complessivo</span>
            <span className="text-2xl font-semibold tabular-nums">{euro(overall.gross)}</span>
            <span className="text-xs text-muted-foreground">
              {markets(overall.eventsCount)}
              {archiveMarkets > 0
                ? ` (${overall.appEventsCount} in cassa, ${archiveMarkets} d'archivio)`
                : ""}
              {overall.directGross > 0 ? ` · dirette ${euro(overall.directGross)}` : ""}
              {overall.onlineGross > 0 ? ` · online ${euro(overall.onlineGross)}` : ""}
            </span>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-linea bg-card px-4 py-3">
            <span className="text-sm text-muted-foreground">Netto complessivo (spese escluse)</span>
            {overall.appEventsCount > 0 ? (
              <>
                <span
                  className={cn(
                    "text-2xl font-semibold tabular-nums",
                    overall.net < 0 && "text-mattone",
                  )}
                >
                  {euro(overall.net)}
                </span>
                <span className="text-xs text-muted-foreground">
                  Solo mercatini in cassa: archivio e negozio online non hanno le spese
                </span>
              </>
            ) : (
              <>
                <span className="text-2xl font-semibold text-muted-foreground">—</span>
                <span className="text-xs text-muted-foreground">
                  Comparirà con il primo mercatino registrato in cassa
                </span>
              </>
            )}
          </div>
        </section>

        {/* Dal Mac in su: tutta la colonna destra, ferma mentre si scorrono gli anni */}
        <aside
          aria-label="Grafici"
          className="lg:sticky lg:top-16 lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
          <StatsCharts years={chartYears} />
        </aside>

        <div className="flex flex-col gap-8 lg:col-start-1">
          <OnlineRefresh needsRefresh={online.needsRefresh} updatedText={updatedText} />
          {stats.years.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Ancora nessun dato: compariranno qui i mercatini con le loro vendite.
            </p>
          ) : (
            stats.years.map((y) => (
              <YearSection
                key={y.year}
                y={y}
                orders={online.orders[y.year] ?? []}
                directSales={(directSales[y.year] ?? []).map(toDirectSaleView)}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function extraDetail(x: StatsExtra): string | null {
  const parts = [
    x.eventsCount !== null ? markets(x.eventsCount) : null,
    x.ordersCount !== null ? `${x.ordersCount} ${x.ordersCount === 1 ? "ordine" : "ordini"}` : null,
    x.salesCount ? `${x.salesCount} ${x.salesCount === 1 ? "vendita" : "vendite"}` : null,
    x.note,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

const STATUS_LABEL: Record<string, string> = {
  processing: "in lavorazione",
  "on-hold": "in sospeso",
  refunded: "rimborsato",
};

const toOrderView = (o: OnlineOrder): OrderView => ({
  id: o.id,
  number: o.number,
  date: formatEventDateShort(o.createdAt.slice(0, 10)),
  customer: o.customer,
  totalCents: o.totalCents,
  netCents: orderNetCents(o),
  shippingCents: o.shippingCents,
  refundedCents: o.refundedCents,
  discountCents: o.discountCents,
  paymentMethod: o.paymentMethod,
  // Rimborsato: basta l'importo rimborsato, già mostrato nella riga
  status: o.status === "refunded" && o.refundedCents > 0 ? null : (STATUS_LABEL[o.status] ?? null),
});

function lineText(l: SaleWithLines["lines"][number]): string {
  const base = `${l.qty} × ${l.name}`;
  if (!l.discount_type || l.discount_cents === 0) return base;
  if (l.discount_type === "percent" && l.discount_value === 100) return `${base} (omaggio)`;
  return `${base} (−${l.discount_type === "percent" ? `${l.discount_value}%` : formatEuro(l.discount_cents)})`;
}

const toDirectSaleView = ({ sale, lines }: SaleWithLines): DirectSaleView => ({
  id: sale.id,
  number: sale.event_number,
  date: formatEventDateShort(isoDateInRome(new Date(sale.created_at))),
  customer:
    [sale.customer_first_name, sale.customer_last_name].filter(Boolean).join(" ") ||
    sale.customer_email ||
    null,
  payment: sale.payment,
  awaitingPayment: sale.pay_later === 1 && sale.paid_at === null,
  totalCents: sale.total_cents,
  lines: lines.map(lineText),
});

function YearSection({
  y,
  orders,
  directSales,
}: {
  y: StatsYear;
  orders: OnlineOrder[];
  directSales: DirectSaleView[];
}) {
  const hasExtras = y.extras.length > 0;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-lg font-semibold">
          {y.year}
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {markets(y.eventsCount)}
          </span>
        </h2>
        <p className="flex gap-4 text-sm tabular-nums">
          <span>
            <span className="text-muted-foreground">Lordo </span>
            <span className="font-semibold">{euro(y.gross)}</span>
          </span>
          <span>
            <span className="text-muted-foreground">Netto </span>
            {y.events.length > 0 ? (
              <>
                <span className={cn("font-semibold", y.net < 0 && "text-mattone")}>
                  {euro(y.net)}
                </span>
                {hasExtras ? <span className="text-muted-foreground">*</span> : null}
              </>
            ) : (
              // Nessun mercatino in cassa: il netto non è noto
              <span className="text-muted-foreground">—</span>
            )}
          </span>
        </p>
      </div>
      <div className="overflow-hidden rounded-lg border border-linea bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pl-4 font-normal">
                Voce
              </th>
              <th scope="col" className="w-24 py-2 text-right font-normal sm:w-28">
                Lordo
              </th>
              <th scope="col" className="w-24 py-2 pr-4 text-right font-normal sm:w-28">
                Netto
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {y.events.map((e) => (
              <tr key={e.id}>
                <td className="py-2.5 pl-4">
                  <Link
                    href={`/vendite?evento=${encodeURIComponent(e.id)}&da=statistiche`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {e.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {formatEventDateShort(e.date)} · {e.salesCount}{" "}
                    {e.salesCount === 1 ? "vendita" : "vendite"}
                    {e.active ? (
                      <span className="ml-2 inline-block rounded-sm bg-salvia-chiara px-1.5 py-px whitespace-nowrap text-salvia-scura">
                        in corso
                      </span>
                    ) : null}
                  </span>
                </td>
                <td className="py-2.5 text-right tabular-nums">{euro(e.gross)}</td>
                <td
                  className={cn("py-2.5 pr-4 text-right tabular-nums", e.net < 0 && "text-mattone")}
                >
                  {euro(e.net)}
                </td>
              </tr>
            ))}
            {y.extras.map((x, i) => {
              const detail = extraDetail(x);
              if (x.kind === "direct") {
                return (
                  <DirectSalesRow
                    key={`${x.kind}-${i}`}
                    label={x.label}
                    detail={detail}
                    grossText={euro(x.gross)}
                    sales={directSales}
                  />
                );
              }
              if (x.kind === "online") {
                return (
                  <OnlineOrdersRow
                    key={`${x.kind}-${i}`}
                    label={x.label}
                    detail={detail}
                    grossText={euro(x.gross)}
                    orders={orders.map(toOrderView)}
                  />
                );
              }
              return (
                <tr key={`${x.kind}-${i}`}>
                  <td className="py-2.5 pl-4">
                    <span className="font-medium">{x.label}</span>
                    {detail ? (
                      <span className="block text-xs text-muted-foreground">{detail}</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{euro(x.gross)}</td>
                  <td className="py-2.5 pr-4 text-right text-muted-foreground">—</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hasExtras && y.events.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          * Il netto comprende solo i mercatini in cassa: per le altre voci c&apos;è solo il lordo.
        </p>
      ) : null}
    </section>
  );
}
