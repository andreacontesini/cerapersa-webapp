"use client";

import { useState } from "react";
import { formatEuro } from "@/lib/money";
import { CATEGORIES, type CategoryKey, type ProductSale } from "@/lib/product-stats";
import { cn } from "@/lib/utils";

/**
 * Grafici delle Statistiche, in HTML (niente librerie: il Worker resta leggero).
 * Colori verificati con il validatore della palette (contrasto e daltonismo) sul bianco
 * delle schede; testi sempre negli inchiostri del testo, mai nel colore della serie.
 * Quattro tinte terrose (petrolio, ocra, prugna, terracotta) per fonti e categorie, ognuna con
 * la sua legenda. Colonne di 40 px con l'estremità arrotondata, 2 px di bianco fra i pezzi,
 * griglia a linea sottile continua.
 */
const SERIES = [
  { key: "mercatini", label: "Mercatini", color: "#00849c" },
  { key: "archivio", label: "Conti vendita e altro", color: "#b98d3d" },
  { key: "diretta", label: "Vendite dirette", color: "#7b5696" },
  { key: "online", label: "Negozio online", color: "#b55f40" },
] as const;

type Series = (typeof SERIES)[number];

export interface ChartYear {
  year: number;
  /** Mercatini in cassa e d'archivio */
  mercatini: number;
  diretta: number;
  archivio: number;
  online: number;
  /** Mercatini dell'anno (in cassa più d'archivio) */
  markets: number;
  /** Lordo dei soli mercatini: base della media */
  marketsGross: number;
}

const euros = (cents: number) => Math.round(cents / 100);

/** Importo intero in euro: "840 €", "8.420 €". */
const euroShort = (cents: number) =>
  new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0, useGrouping: "always" }).format(
    euros(cents),
  ) + " €";

/** Tacche dell'asse: compatte da 10.000 € in su ("10k €"), come tutte quelle dello stesso asse. */
const axisFormat = (max: number) => (cents: number) =>
  euros(max) >= 10000
    ? `${Math.round(euros(cents) / 100) / 10}k €`.replace(".", ",")
    : euroShort(cents);

/** Passo "tondo" (1, 2, 2,5, 5 per una potenza di 10) per avere al più 4 intervalli. */
function niceScale(v: number): { max: number; ticks: number[] } {
  if (v <= 0) return { max: 1, ticks: [0, 1] };
  const raw = v / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  const n = Math.ceil(v / step);
  return { max: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) };
}

const share = (part: number, total: number) =>
  total > 0 ? `${Math.round((part / total) * 100)}%` : "—";

export function StatsCharts({ years, products }: { years: ChartYear[]; products: ProductSale[] }) {
  // Dal più vecchio a sinistra
  const data = [...years].sort((a, b) => a.year - b.year);
  if (data.length === 0) return null;
  const present = SERIES.filter((s) => data.some((d) => d[s.key] > 0));
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <RevenueChart data={data} series={present} />
      {data.some((d) => d.markets > 0) ? <AverageChart data={data} /> : null}
      {products.length > 0 ? <CategoryChart products={products} /> : null}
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
    <section className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-4 md:p-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Area del grafico: griglia a linea sottile sulle tacche, colonne per anno, anni sotto. */
function Plot<T extends { year: number }>({
  ticks,
  max,
  format,
  label,
  data,
  sub,
  children,
}: {
  ticks: number[];
  max: number;
  format: (v: number) => string;
  label: string;
  data: T[];
  /** Seconda riga sotto l'anno (facoltativa) */
  sub?: (d: T) => string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3" role="img" aria-label={label}>
      <div className="relative h-52 min-w-9 text-right text-[11px] text-muted-foreground tabular-nums lg:h-60">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
            style={{ top: `${(1 - t / max) * 100}%` }}
          >
            {format(t)}
          </span>
        ))}
      </div>
      <div className="relative h-52 lg:h-60">
        {ticks.map((t) => (
          <div
            key={t}
            aria-hidden
            className={cn("absolute inset-x-0 h-px", t === 0 ? "bg-foreground/20" : "bg-linea/70")}
            style={{ top: `${(1 - t / max) * 100}%` }}
          />
        ))}
        <div className="absolute inset-0 flex items-end">{children}</div>
      </div>
      <span />
      <div className="flex pt-2 text-xs text-muted-foreground tabular-nums">
        {data.map((d) => (
          <span key={d.year} className="flex flex-1 flex-col items-center gap-0.5">
            <span className="text-foreground/80">{d.year}</span>
            {sub ? <span className="text-[11px]">{sub(d)}</span> : null}
          </span>
        ))}
      </div>
    </div>
  );
}

type Align = "left" | "center" | "right";

/** Prima colonna allineata a sinistra, ultima a destra, le altre centrate: mai fuori dalla scheda. */
const alignFor = (i: number, n: number): Align =>
  n === 1 ? "center" : i === 0 ? "left" : i === n - 1 ? "right" : "center";

function Tooltip({ children, align }: { children: React.ReactNode; align: Align }) {
  return (
    <div
      role="tooltip"
      className={cn(
        "pointer-events-none absolute bottom-full z-10 mb-1 w-max max-w-72 rounded-md border border-linea bg-card px-3 py-2 text-left text-xs shadow-[0_6px_20px_rgb(59_55_56/0.14)]",
        align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2",
      )}
    >
      {children}
    </div>
  );
}

/** Fascia dell'anno: tutta l'altezza è il bersaglio del mouse, la colonna sta al centro. */
function Slot({
  year,
  hover,
  setHover,
  ariaLabel,
  children,
}: {
  year: number;
  hover: number | null;
  setHover: (y: number | null) => void;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(
        "relative flex h-full flex-1 flex-col items-center justify-end rounded-sm transition-opacity outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        hover !== null && hover !== year && "opacity-45",
      )}
      onMouseEnter={() => setHover(year)}
      onMouseLeave={() => setHover(null)}
      onFocus={() => setHover(year)}
      onBlur={() => setHover(null)}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}

export function Swatch({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-2.5 shrink-0 rounded-[3px]", className)}
      style={{ background: color }}
    />
  );
}

function RevenueChart({ data, series }: { data: ChartYear[]; series: Series[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = (d: ChartYear) => d.mercatini + d.diretta + d.archivio + d.online;
  const { max, ticks } = niceScale(Math.max(...data.map(total)));
  return (
    <ChartCard title="Lordo per anno" subtitle="Da dove arrivano gli incassi">
      {series.length > 1 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <Swatch color={s.color} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <Plot
        ticks={ticks}
        max={max}
        format={axisFormat(max)}
        data={data}
        label={`Lordo per anno: ${data.map((d) => `${d.year} ${euroShort(total(d))}`).join(", ")}`}
      >
        {data.map((d, i) => {
          const t = total(d);
          const shown = series.filter((s) => d[s.key] > 0);
          return (
            <Slot
              key={d.year}
              year={d.year}
              hover={hover}
              setHover={setHover}
              ariaLabel={`${d.year}: ${euroShort(t)}`}
            >
              {/* Totale sulla colonna: l'unica etichetta diretta */}
              <span className="mb-1.5 text-[11px] font-medium tabular-nums">{euroShort(t)}</span>
              <span
                className="flex w-10 flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]"
                style={{ height: `${(t / max) * 100}%` }}
              >
                {shown.map((s) => (
                  <span
                    key={s.key}
                    className="w-full"
                    style={{ background: s.color, flexGrow: d[s.key], flexBasis: 0, minHeight: 2 }}
                  />
                ))}
              </span>
              {hover === d.year ? (
                <Tooltip align={alignFor(i, data.length)}>
                  <p className="mb-1.5 font-semibold">{d.year}</p>
                  <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-2 gap-y-0.5">
                    {series.map((s) => (
                      <p key={s.key} className="contents">
                        <Swatch color={s.color} className="size-2 rounded-[2px]" />
                        <span className="text-muted-foreground">{s.label}</span>
                        <span className="text-right tabular-nums">{formatEuro(d[s.key])}</span>
                        <span className="w-9 text-right text-muted-foreground tabular-nums">
                          {d[s.key] > 0 ? share(d[s.key], t) : ""}
                        </span>
                      </p>
                    ))}
                  </div>
                  <p className="mt-1.5 flex justify-between gap-4 border-t border-linea pt-1.5 font-medium">
                    <span>Totale</span>
                    <span className="tabular-nums">{formatEuro(t)}</span>
                  </p>
                </Tooltip>
              ) : null}
            </Slot>
          );
        })}
      </Plot>
    </ChartCard>
  );
}

const AVERAGE_COLOR = "#5f6657"; // salvia scura del marchio: una sola serie, nessuna legenda

function AverageChart({ data }: { data: ChartYear[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const avg = (d: ChartYear) => (d.markets > 0 ? d.marketsGross / d.markets : 0);
  const { max, ticks } = niceScale(Math.max(...data.map(avg)));
  return (
    <ChartCard
      title="Media per mercatino"
      subtitle="Lordo medio di un mercatino, in cassa e d'archivio"
    >
      <Plot
        ticks={ticks}
        max={max}
        format={axisFormat(max)}
        data={data}
        sub={(d) => (d.markets === 1 ? "1 mercatino" : `${d.markets} mercatini`)}
        label={`Media per mercatino: ${data
          .map((d) => `${d.year} ${d.markets > 0 ? euroShort(avg(d)) : "nessun mercatino"}`)
          .join(", ")}`}
      >
        {data.map((d, i) => {
          const a = avg(d);
          return (
            <Slot
              key={d.year}
              year={d.year}
              hover={hover}
              setHover={setHover}
              ariaLabel={`${d.year}: ${d.markets > 0 ? `${euroShort(a)} a mercatino` : "nessun mercatino"}`}
            >
              <span className="mb-1.5 text-[11px] font-medium tabular-nums">
                {d.markets > 0 ? euroShort(a) : "—"}
              </span>
              <span
                className="w-10 rounded-t-[4px]"
                style={{
                  height: `${(a / max) * 100}%`,
                  minHeight: a > 0 ? 2 : 0,
                  background: AVERAGE_COLOR,
                }}
              />
              {hover === d.year && d.markets > 0 ? (
                <Tooltip align={alignFor(i, data.length)}>
                  <p className="mb-1.5 font-semibold">{d.year}</p>
                  <p className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Media a mercatino</span>
                    <span className="font-medium tabular-nums">{formatEuro(Math.round(a))}</span>
                  </p>
                  <p className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Mercatini</span>
                    <span className="tabular-nums">{d.markets}</span>
                  </p>
                  <p className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Lordo dei mercatini</span>
                    <span className="tabular-nums">{formatEuro(d.marketsGross)}</span>
                  </p>
                </Tooltip>
              ) : null}
            </Slot>
          );
        })}
      </Plot>
    </ChartCard>
  );
}

/** Colori delle categorie (validati come quelli delle fonti), nell'ordine di CATEGORIES. */
export const CATEGORY_COLOR: Record<CategoryKey, string> = {
  candele: "#b55f40",
  spray: "#00849c",
  altro: "#b98d3d",
};

const pieces = (n: number) => `${n} ${n === 1 ? "pezzo" : "pezzi"}`;

function CategoryLegend({ keys }: { keys: readonly CategoryKey[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {CATEGORIES.filter((c) => keys.includes(c.key)).map((c) => (
        <li key={c.key} className="flex items-center gap-1.5">
          <Swatch color={CATEGORY_COLOR[c.key]} />
          {c.label}
        </li>
      ))}
    </ul>
  );
}

type CategoryYear = { year: number; total: number } & Record<CategoryKey, number>;

function CategoryChart({ products }: { products: ProductSale[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const byYear = new Map<number, CategoryYear>();
  for (const p of products) {
    const y =
      byYear.get(p.year) ??
      ({ year: p.year, total: 0, candele: 0, spray: 0, altro: 0 } as CategoryYear);
    y[p.category] += p.qty;
    y.total += p.qty;
    byYear.set(p.year, y);
  }
  const data = [...byYear.values()].sort((a, b) => a.year - b.year);
  const present = CATEGORIES.filter((c) => data.some((d) => d[c.key] > 0));
  const { max, ticks } = niceScale(Math.max(...data.map((d) => d.total)));
  return (
    <ChartCard
      title="Vendite per categoria"
      subtitle="Pezzi venduti: mercatini, vendite dirette e negozio online"
    >
      <CategoryLegend keys={present.map((c) => c.key)} />
      <Plot
        ticks={ticks}
        max={max}
        format={(v) => new Intl.NumberFormat("it-IT").format(v)}
        data={data}
        label={`Pezzi per categoria: ${data
          .map((d) => `${d.year} ${present.map((c) => `${c.label} ${d[c.key]}`).join(", ")}`)
          .join("; ")}`}
      >
        {data.map((d, i) => {
          const shown = present.filter((c) => d[c.key] > 0);
          return (
            <Slot
              key={d.year}
              year={d.year}
              hover={hover}
              setHover={setHover}
              ariaLabel={`${d.year}: ${pieces(d.total)}`}
            >
              <span className="mb-1.5 text-[11px] font-medium tabular-nums">{d.total}</span>
              <span
                className="flex w-10 flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]"
                style={{ height: `${(d.total / max) * 100}%` }}
              >
                {shown.map((c) => (
                  <span
                    key={c.key}
                    className="w-full"
                    style={{
                      background: CATEGORY_COLOR[c.key],
                      flexGrow: d[c.key],
                      flexBasis: 0,
                      minHeight: 2,
                    }}
                  />
                ))}
              </span>
              {hover === d.year ? (
                <Tooltip align={alignFor(i, data.length)}>
                  <p className="mb-1.5 font-semibold">{d.year}</p>
                  <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-2 gap-y-0.5">
                    {present.map((c) => (
                      <p key={c.key} className="contents">
                        <Swatch color={CATEGORY_COLOR[c.key]} className="size-2 rounded-[2px]" />
                        <span className="text-muted-foreground">{c.label}</span>
                        <span className="text-right tabular-nums">{d[c.key]}</span>
                        <span className="w-9 text-right text-muted-foreground tabular-nums">
                          {d[c.key] > 0 ? share(d[c.key], d.total) : ""}
                        </span>
                      </p>
                    ))}
                  </div>
                  <p className="mt-1.5 flex justify-between gap-4 border-t border-linea pt-1.5 font-medium">
                    <span>Totale</span>
                    <span className="tabular-nums">{pieces(d.total)}</span>
                  </p>
                </Tooltip>
              ) : null}
            </Slot>
          );
        })}
      </Plot>
    </ChartCard>
  );
}

export function Segmented<T extends string | number | null>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-fit rounded-md border border-linea p-0.5"
    >
      {choices.map((c) => (
        <button
          key={c.label}
          type="button"
          aria-pressed={value === c.value}
          onClick={() => onChange(c.value)}
          className={cn(
            "rounded-[5px] px-2.5 py-1 text-xs tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            value === c.value
              ? "bg-antracite text-crema"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
