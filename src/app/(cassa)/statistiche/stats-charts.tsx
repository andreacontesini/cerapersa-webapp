"use client";

import { useState } from "react";
import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Grafici delle Statistiche, in HTML (niente librerie: il Worker resta leggero).
 * Colori verificati con il validatore della palette (contrasto e daltonismo) sul bianco
 * delle schede; testi sempre negli inchiostri del testo, mai nel colore della serie.
 */
const SERIES = [
  { key: "cassa", label: "Mercatini in cassa", color: "#3f8050" },
  { key: "diretta", label: "Vendite dirette", color: "#cf5c8e" },
  { key: "archivio", label: "Archivio e conti vendita", color: "#c8870f" },
  { key: "online", label: "Negozio online", color: "#3a6fc0" },
] as const;

type SeriesKey = (typeof SERIES)[number]["key"];

export interface ChartYear {
  year: number;
  cassa: number;
  diretta: number;
  archivio: number;
  online: number;
  /** Mercatini dell'anno (in cassa più d'archivio) */
  markets: number;
}

const euroShort = (cents: number) =>
  new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 }).format(Math.round(cents / 100)) +
  " €";

/** Massimo "tondo" dell'asse: 1, 2, 2,5 o 5 per una potenza di 10. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function StatsCharts({ years }: { years: ChartYear[] }) {
  // Dal più vecchio a sinistra
  const data = [...years].sort((a, b) => a.year - b.year);
  if (data.length === 0) return null;
  const present = SERIES.filter((s) => data.some((d) => d[s.key] > 0));
  return (
    <div className="flex flex-col gap-4">
      <RevenueChart data={data} series={present} />
      <MarketsChart data={data} />
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-linea bg-card px-4 py-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Area del grafico: griglia leggera con 3 righe (0, metà, massimo) e colonne per anno. */
function Plot({
  max,
  format,
  children,
  label,
}: {
  max: number;
  format: (v: number) => string;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-2" role="img" aria-label={label}>
      <div className="relative h-40 w-12 text-right text-[11px] text-muted-foreground tabular-nums lg:h-56">
        {[1, 0.5, 0].map((f) => (
          <span
            key={f}
            className="absolute right-0 -translate-y-1/2"
            style={{ top: `${(1 - f) * 100}%` }}
          >
            {format(max * f)}
          </span>
        ))}
      </div>
      <div className="relative h-40 lg:h-56">
        {[1, 0.5].map((f) => (
          <div
            key={f}
            aria-hidden
            className="absolute inset-x-0 border-t border-dashed border-linea"
            style={{ top: `${(1 - f) * 100}%` }}
          />
        ))}
        <div aria-hidden className="absolute inset-x-0 bottom-0 border-t border-foreground/25" />
        <div className="absolute inset-0 flex items-end justify-around gap-2 px-1">{children}</div>
      </div>
    </div>
  );
}

type Align = "left" | "center" | "right";

/** Prima colonna allineata a sinistra, ultima a destra, le altre centrate: mai fuori dalla scheda. */
const alignFor = (i: number, n: number): Align =>
  i === 0 ? "left" : i === n - 1 ? "right" : "center";

function Tooltip({ children, align }: { children: React.ReactNode; align: Align }) {
  return (
    <div
      role="tooltip"
      className={cn(
        "pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-64 rounded-md border border-linea bg-card px-3 py-2 text-left text-xs shadow-[0_6px_20px_rgb(59_55_56/0.14)]",
        align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2",
      )}
    >
      {children}
    </div>
  );
}

function RevenueChart({ data, series }: { data: ChartYear[]; series: (typeof SERIES)[number][] }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = (d: ChartYear) => d.cassa + d.diretta + d.archivio + d.online;
  const max = niceMax(Math.max(...data.map(total)));
  return (
    <ChartCard title="Lordo per anno" subtitle="Da dove arrivano gli incassi">
      {series.length > 1 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2.5 rounded-[3px]"
                style={{ background: s.color }}
              />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <Plot
        max={max}
        format={euroShort}
        label={`Lordo per anno: ${data.map((d) => `${d.year} ${euroShort(total(d))}`).join(", ")}`}
      >
        {data.map((d, i) => {
          const t = total(d);
          const shown = series.filter((s) => d[s.key] > 0);
          return (
            <button
              key={d.year}
              type="button"
              className="relative flex h-full max-w-24 flex-1 flex-col justify-end outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              onMouseEnter={() => setHover(d.year)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(d.year)}
              onBlur={() => setHover(null)}
              aria-label={`${d.year}: ${euroShort(t)}`}
            >
              {/* Totale sopra la colonna (unica etichetta diretta) */}
              <span className="mb-1 text-center text-[11px] font-medium tabular-nums">
                {euroShort(t)}
              </span>
              <span
                className={cn(
                  "flex flex-col-reverse gap-[2px] transition-opacity",
                  hover !== null && hover !== d.year && "opacity-50",
                )}
                style={{ height: `${(t / max) * 100}%` }}
              >
                {shown.map((s, j) => (
                  <span
                    key={s.key}
                    className={cn("w-full", j === shown.length - 1 && "rounded-t-[4px]")}
                    style={{ background: s.color, flexGrow: d[s.key], flexBasis: 0, minHeight: 2 }}
                  />
                ))}
              </span>
              {hover === d.year ? (
                <Tooltip align={alignFor(i, data.length)}>
                  <p className="mb-1 font-semibold">{d.year}</p>
                  {series.map((s) => (
                    <p key={s.key} className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="size-2 rounded-[2px]"
                        style={{ background: s.color }}
                      />
                      <span className="flex-1 text-muted-foreground">{s.label}</span>
                      <span className="tabular-nums">{formatEuro(d[s.key as SeriesKey])}</span>
                    </p>
                  ))}
                  <p className="mt-1 flex justify-between gap-4 border-t border-linea pt-1 font-medium">
                    <span>Totale</span>
                    <span className="tabular-nums">{formatEuro(t)}</span>
                  </p>
                </Tooltip>
              ) : null}
            </button>
          );
        })}
      </Plot>
      <YearAxis data={data} />
    </ChartCard>
  );
}

function MarketsChart({ data }: { data: ChartYear[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.markets)));
  return (
    <ChartCard title="Mercatini per anno" subtitle="In cassa e d'archivio">
      <Plot
        max={max}
        format={(v) => String(Math.round(v))}
        label={`Mercatini per anno: ${data.map((d) => `${d.year} ${d.markets}`).join(", ")}`}
      >
        {data.map((d, i) => (
          <button
            key={d.year}
            type="button"
            className="relative flex h-full max-w-24 flex-1 flex-col justify-end outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            onMouseEnter={() => setHover(d.year)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(d.year)}
            onBlur={() => setHover(null)}
            aria-label={`${d.year}: ${d.markets} mercatini`}
          >
            <span className="mb-1 text-center text-[11px] font-medium tabular-nums">
              {d.markets}
            </span>
            <span
              className={cn(
                "rounded-t-[4px] bg-antracite/80 transition-opacity",
                hover !== null && hover !== d.year && "opacity-50",
              )}
              style={{ height: `${(d.markets / max) * 100}%`, minHeight: d.markets > 0 ? 2 : 0 }}
            />
            {hover === d.year ? (
              <Tooltip align={alignFor(i, data.length)}>
                <p className="font-semibold">{d.year}</p>
                <p className="text-muted-foreground">
                  {d.markets} {d.markets === 1 ? "mercatino" : "mercatini"}
                </p>
              </Tooltip>
            ) : null}
          </button>
        ))}
      </Plot>
      <YearAxis data={data} />
    </ChartCard>
  );
}

function YearAxis({ data }: { data: ChartYear[] }) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-2">
      <span className="w-12" />
      <div className="flex justify-around gap-2 px-1 text-xs text-muted-foreground tabular-nums">
        {data.map((d) => (
          <span key={d.year} className="max-w-24 flex-1 text-center">
            {d.year}
          </span>
        ))}
      </div>
    </div>
  );
}
