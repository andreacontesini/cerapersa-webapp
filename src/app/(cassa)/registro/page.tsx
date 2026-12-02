import { CircleAlert, CircleX, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/server";
import { LOG_RETENTION_DAYS, listSystemLog, type LogLevel, type LogSource } from "@/lib/system-log";
import { formatDate, formatTime, isoDateInRome } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Registro" };

const PAGE_SIZE = 100;

const LEVELS = [
  { value: "", label: "Tutto" },
  { value: "warn", label: "Avvisi ed errori" },
  { value: "error", label: "Solo errori" },
] as const;

const SOURCES: { value: LogSource | ""; label: string }[] = [
  { value: "", label: "Tutte le origini" },
  { value: "ordini", label: "Ordini online" },
  { value: "webhook", label: "Webhook" },
  { value: "controlli", label: "Controlli" },
  { value: "brevo", label: "Brevo" },
  { value: "cassa", label: "Cassa" },
  { value: "server", label: "Server" },
];

const SOURCE_LABEL = Object.fromEntries(SOURCES.map((s) => [s.value, s.label])) as Record<
  LogSource,
  string
>;

const LEVEL_ICON: Record<LogLevel, React.ReactNode> = {
  info: <Info aria-label="informazione" className="size-4 text-muted-foreground" />,
  warn: <CircleAlert aria-label="avviso" className="size-4 text-ambra" />,
  error: <CircleX aria-label="errore" className="size-4 text-mattone" />,
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Registro di sistema: ordini online, webhook, Brevo, controlli ed errori. Fuori dal menu. */
export default async function RegistroPage({ searchParams }: PageProps<"/registro">) {
  const params = await searchParams;
  const level = first(params.livello);
  const source = first(params.origine);
  const before = Number(first(params.prima)) || undefined;
  const minLevel = level === "warn" || level === "error" ? level : undefined;
  const sourceFilter = SOURCES.some((s) => s.value === source && s.value)
    ? (source as LogSource)
    : undefined;

  const rows = await listSystemLog(getDb(), {
    minLevel,
    source: sourceFilter,
    beforeId: before,
    limit: PAGE_SIZE + 1,
  });
  const more = rows.length > PAGE_SIZE;
  const shown = rows.slice(0, PAGE_SIZE);

  const href = (over: { livello?: string; origine?: string; prima?: number }) => {
    const q = new URLSearchParams();
    const l = over.livello ?? level;
    const o = over.origine ?? source;
    if (l) q.set("livello", l);
    if (o) q.set("origine", o);
    if (over.prima) q.set("prima", String(over.prima));
    const s = q.toString();
    return s ? `/registro?${s}` : "/registro";
  };

  const today = isoDateInRome();
  const when = (iso: string) => {
    const d = new Date(iso);
    return isoDateInRome(d) === today ? formatTime(d) : `${formatDate(d)} ${formatTime(d)}`;
  };

  const chip = (active: boolean) =>
    cn(
      "shrink-0 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors max-md:py-2",
      active
        ? "bg-antracite text-crema"
        : "text-muted-foreground hover:bg-black/[0.05] hover:text-foreground",
    );

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Registro</h1>
        <p className="text-sm text-muted-foreground">
          Cosa succede dietro le quinte: ordini online, webhook, invii a Brevo, controlli periodici
          ed errori. Si tengono gli ultimi {LOG_RETENTION_DAYS} giorni.
        </p>
      </header>

      <div className="flex flex-col gap-2">
        <nav aria-label="Gravità" className="flex flex-wrap gap-1">
          {LEVELS.map((l) => (
            <Link
              key={l.value}
              href={href({ livello: l.value, prima: undefined })}
              aria-current={level === l.value ? "page" : undefined}
              className={chip(level === l.value)}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <nav
          aria-label="Origine"
          className="-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 max-md:[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] md:mx-0 md:flex-wrap md:px-0"
        >
          {SOURCES.map((s) => (
            <Link
              key={s.value}
              href={href({ origine: s.value, prima: undefined })}
              aria-current={source === s.value ? "page" : undefined}
              className={chip(source === s.value)}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg border border-dashed border-linea px-4 py-10 text-center text-sm text-muted-foreground">
          {before ? "Non ci sono voci più vecchie." : "Nessuna voce con questi filtri."}
        </p>
      ) : (
        <ol className="divide-y divide-linea rounded-lg border border-linea bg-card">
          {shown.map((r) => (
            <li
              key={r.id}
              className={cn(
                "grid grid-cols-[1rem_1fr] gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[1rem_7.5rem_6.5rem_1fr]",
                r.level === "error" && "bg-mattone-chiaro/40",
              )}
            >
              <span className="pt-0.5">{LEVEL_ICON[r.level]}</span>
              <span className="text-xs text-muted-foreground tabular-nums sm:pt-0.5 sm:text-sm">
                {when(r.at)}
                <span className="sm:hidden"> · {SOURCE_LABEL[r.source] ?? r.source}</span>
              </span>
              <span className="hidden pt-0.5 text-sm text-muted-foreground sm:block">
                {SOURCE_LABEL[r.source] ?? r.source}
              </span>
              <div className="col-start-2 flex min-w-0 flex-col gap-1 sm:col-start-auto">
                <p className="text-sm break-words">{r.message}</p>
                {r.detail ? (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer select-none">Dettaglio tecnico</summary>
                    <pre className="mt-1 max-h-48 overflow-auto rounded-md bg-muted p-2 break-words whitespace-pre-wrap">
                      {r.detail}
                    </pre>
                  </details>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}

      {more ? (
        <div>
          <Link
            href={href({ prima: shown[shown.length - 1].id })}
            className="inline-flex h-10 items-center rounded-md border border-linea bg-card px-4 text-sm font-medium hover:bg-muted"
          >
            Voci più vecchie
          </Link>
        </div>
      ) : null}
    </div>
  );
}
