"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToInput, formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";
import { deleteArchiveAction, saveArchiveAction } from "./actions";

interface Row {
  year: number;
  grossCents: number;
  note: string | null;
  eventsCount: number | null;
}

/**
 * Archivio di prima dell'app: lordo per anno dei mercatini non registrati in cassa.
 * Un valore per anno; salvando un anno già presente lo si corregge.
 */
export function ArchiveEditor({ rows }: { rows: Row[] }) {
  const [year, setYear] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [events, setEvents] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const existing = rows.some((r) => String(r.year) === year.trim());

  const edit = (r: Row) => {
    setYear(String(r.year));
    setAmount(centsToInput(r.grossCents));
    setNote(r.note ?? "");
    setEvents(r.eventsCount === null ? "" : String(r.eventsCount));
    setError(null);
    setConfirming(null);
  };

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await saveArchiveAction({ year, amount, note, events });
      if (res.error) {
        setError(res.error);
        return;
      }
      toast.success(existing ? `Archivio ${year} corretto` : `Archivio ${year} aggiunto`);
      setYear("");
      setAmount("");
      setNote("");
      setEvents("");
    });
  }

  function remove(y: number) {
    startTransition(async () => {
      const res = await deleteArchiveAction(y);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      setConfirming(null);
      toast.success(`Archivio ${y} eliminato`);
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">Archivio di prima dell&apos;app</h2>
        <p className="text-sm text-muted-foreground">
          Incasso lordo per anno dei mercatini non registrati in cassa. Si somma al lordo
          dell&apos;anno; il netto non lo comprende.
        </p>
      </div>

      {rows.length > 0 ? (
        <ul className="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-card">
          {rows.map((r) => (
            <li key={r.year} className="flex flex-col gap-2 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <span className="w-12 font-semibold tabular-nums">{r.year}</span>
                <span className="min-w-0 flex-1">
                  <span className="tabular-nums">{formatEuro(r.grossCents)}</span>
                  {r.note || r.eventsCount !== null ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      {[
                        r.eventsCount !== null
                          ? `${r.eventsCount} ${r.eventsCount === 1 ? "mercatino" : "mercatini"}`
                          : null,
                        r.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="max-md:size-10"
                  aria-label={`Correggi l'archivio ${r.year}`}
                  disabled={pending}
                  onClick={() => edit(r)}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-mattone max-md:size-10"
                  aria-label={`Elimina l'archivio ${r.year}`}
                  disabled={pending}
                  onClick={() => setConfirming(r.year)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              {confirming === r.year ? (
                <div
                  role="alertdialog"
                  aria-label={`Conferma eliminazione archivio ${r.year}`}
                  className="flex flex-col gap-3 rounded-md bg-mattone-chiaro p-3 text-sm"
                >
                  <p>Eliminare l&apos;archivio del {r.year}?</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      variant="outline"
                      className="max-sm:h-11"
                      disabled={pending}
                      onClick={() => setConfirming(null)}
                    >
                      No, tienilo
                    </Button>
                    <Button
                      variant="destructive"
                      className="max-sm:h-11"
                      disabled={pending}
                      onClick={() => remove(r.year)}
                    >
                      Sì, elimina
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <form
        onSubmit={save}
        className="flex flex-col gap-3 rounded-lg border border-linea bg-card px-4 py-3"
      >
        <div className="grid grid-cols-[6rem_1fr_6rem] gap-3 sm:grid-cols-[6rem_9rem_6rem_1fr]">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ar-year">Anno</Label>
            <Input
              id="ar-year"
              inputMode="numeric"
              placeholder="2024"
              maxLength={4}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ar-amount">Lordo (€)</Label>
            <Input
              id="ar-amount"
              inputMode="decimal"
              placeholder="1500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ar-events">Mercatini</Label>
            <Input
              id="ar-events"
              inputMode="numeric"
              placeholder="5"
              maxLength={3}
              value={events}
              onChange={(e) => setEvents(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="col-span-3 flex flex-col gap-1.5 sm:col-span-1">
            <Label htmlFor="ar-note">Nota (facoltativa)</Label>
            <Input
              id="ar-note"
              placeholder="es. fino al 3 dicembre"
              maxLength={60}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>
        {/* Spazio dell'errore sempre riservato */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <p role="alert" className="min-h-5 flex-1 text-sm text-mattone">
            {error}
          </p>
          {/* Larghezza fissa: il testo cambia tra Aggiungi e Correggi */}
          <Button type="submit" className={cn("min-w-32 max-sm:h-11")} disabled={pending}>
            {existing ? "Correggi" : "Aggiungi"}
          </Button>
        </div>
      </form>
    </section>
  );
}
