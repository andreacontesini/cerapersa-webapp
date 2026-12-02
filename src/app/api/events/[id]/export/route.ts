import type { NextRequest } from "next/server";
import { unauthorizedResponse } from "@/lib/auth/server";
import { getDb } from "@/lib/db/server";
import { eventExportFilename, eventExportXlsx } from "@/lib/event-export";
import { getEvent } from "@/lib/events-repo";
import { listExpenses } from "@/lib/expenses-repo";
import { listSales } from "@/lib/sales-repo";

export const dynamic = "force-dynamic";

/** File Excel del mercatino (Riepilogo, Prodotti venduti, Vendite), da salvare su Drive. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/events/[id]/export">) {
  const denied = await unauthorizedResponse();
  if (denied) return denied;
  const { id } = await ctx.params;
  const db = getDb();
  const event = await getEvent(db, id);
  if (!event) {
    return Response.json(
      { error: "Evento non trovato" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  const [sales, expenses] = await Promise.all([listSales(db, id), listExpenses(db, id)]);
  const file = eventExportXlsx(event, sales, expenses);
  const filename = eventExportFilename(event);
  // Nome semplice per i browser vecchi, completo (UTF-8) per gli altri
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
  return new Response(file as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
