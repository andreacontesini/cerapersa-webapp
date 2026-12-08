import type { Metadata } from "next";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/layout/page";
import { getDb } from "@/lib/db/server";
import { getActiveEvent } from "@/lib/event-stock-repo";
import { listOpenReservations, parseLines, reservationTotal } from "@/lib/reservations";
import { formatDate, isoDateInRome } from "@/lib/time";
import { ReservationList, type ReservationView } from "./reservation-list";

export const metadata: Metadata = { title: "Prenotazioni" };

export default async function PrenotazioniPage() {
  await connection();
  const db = getDb();
  const [rows, event] = await Promise.all([
    listOpenReservations(db),
    getActiveEvent(db).catch(() => null),
  ]);
  const today = isoDateInRome();
  const items: ReservationView[] = rows.map((r) => {
    const lines = parseLines(r.lines);
    return {
      id: r.id,
      number: r.number,
      customerName: r.customer_name,
      note: r.note ?? "",
      pickupOn: r.pickup_on ?? "",
      overdue: r.pickup_on !== null && r.pickup_on < today,
      today: r.pickup_on === today,
      createdOn: formatDate(new Date(r.created_at)),
      createdBy: r.created_by_name,
      lines,
      totalCents: reservationTotal(lines),
      // Creazione o modifica rimasta a metà (WooCommerce non raggiunto)
      incomplete: r.cancel_plan
        ? "cancel"
        : r.stock_applied !== 1 || r.edit_plan !== null
          ? "edit"
          : null,
    };
  });

  return (
    <Page>
      <PageHeader
        title="Prenotazioni"
        description={
          <>
            Pezzi messi da parte per un cliente: sono già fuori dalla giacenza del sito. Si
            prenotano dalla cassa a mercatino spento, con &ldquo;Prenota per un cliente&rdquo;.
          </>
        }
      />
      {event ? (
        <p
          role="status"
          className="rounded-md border border-ambra/30 bg-ambra-chiara px-4 py-3 text-sm"
        >
          <span className="font-semibold">È attivo il mercatino {event.name}.</span> Ritiri e
          modifiche si fanno a mercatino spento; annullare una prenotazione si può sempre.
        </p>
      ) : null}
      <ReservationList items={items} eventActive={event !== null} />
    </Page>
  );
}
