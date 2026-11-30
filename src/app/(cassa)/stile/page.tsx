import type { Metadata } from "next";
import { TriangleAlert, WifiOff } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatEuro } from "@/lib/money";
import { TileDemo } from "./tile-demo";

export const metadata: Metadata = { title: "Stile" };

const COLORS = [
  {
    name: "Antracite",
    hex: "#3b3738",
    use: "Testi e azioni principali",
    className: "bg-antracite",
  },
  { name: "Crema", hex: "#fcfaf6", use: "Sfondo", className: "bg-crema" },
  { name: "Salvia", hex: "#bbbfb4", use: "Accento, selezioni", className: "bg-salvia" },
  {
    name: "Salvia scura",
    hex: "#5f6657",
    use: "Pezzi al banco, conferme",
    className: "bg-salvia-scura",
  },
  { name: "Ambra", hex: "#8a5d10", use: "Avvisi, ultimo pezzo", className: "bg-ambra" },
  { name: "Mattone", hex: "#a3402f", use: "Errori, senza rete", className: "bg-mattone" },
  { name: "Fumo", hex: "#909097", use: "Bordi e disattivi", className: "bg-fumo" },
];

const TYPE_SCALE = [
  { label: "Totale, 44", className: "text-3xl font-semibold", sample: formatEuro(11250) },
  { label: "Nome evento, 30", className: "text-2xl font-semibold", sample: "Beauty Garden" },
  {
    label: "Titolo pagina, 24",
    className: "text-xl font-semibold",
    sample: "Carico per Beauty Garden",
  },
  { label: "Sezione, 19", className: "text-lg font-semibold", sample: "Candele di soia" },
  { label: "Prodotto, 17", className: "text-md font-medium", sample: "Pumpkin Pie" },
  { label: "Testo, 15", className: "text-base", sample: "Indica quanti pezzi porti al mercatino." },
  {
    label: "Secondario, 13",
    className: "text-sm text-muted-foreground",
    sample: "Sola lettura in modalità test",
  },
  { label: "Dettaglio, 12", className: "text-xs text-muted-foreground", sample: "3 al banco" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-linea pt-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function StilePage() {
  return (
    <div className="flex max-w-5xl flex-col gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold">Stile della cassa</h1>
        <p className="max-w-prose text-muted-foreground">
          Colori e logo presi dal sito cera-persa.it, carattere Inter. Tutte le schermate della
          cassa useranno questi elementi.
        </p>
      </header>

      <Section title="Logo">
        <div className="flex flex-wrap items-end gap-10">
          <Logo className="h-8 text-antracite" />
          <Logo variant="stacked" className="h-20 text-antracite" />
          <div className="rounded-md bg-antracite px-6 py-5">
            <Logo className="h-6 text-crema" />
          </div>
          <Logo className="h-6 text-salvia-scura" />
        </div>
      </Section>

      <Section title="Colori">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
          {COLORS.map((c) => (
            <li key={c.hex} className="flex items-center gap-3">
              <span className={`size-12 shrink-0 rounded-md border border-linea ${c.className}`} />
              <span className="flex flex-col">
                <span className="font-medium">{c.name}</span>
                <span className="text-sm text-muted-foreground">
                  {c.hex}, {c.use.toLowerCase()}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Caratteri">
        <p className="max-w-prose text-muted-foreground">
          Inter, scelto per la leggibilità in cassa, in tre pesi: normale per i testi, medio per
          nomi ed etichette, semibold solo per titoli e totali. Le cifre hanno tutte la stessa
          larghezza.
        </p>
        <dl className="flex flex-col divide-y divide-linea">
          {TYPE_SCALE.map((t) => (
            <div key={t.label} className="grid grid-cols-[11rem_1fr] items-baseline gap-4 py-3">
              <dt className="text-sm text-muted-foreground">{t.label}</dt>
              <dd className={t.className}>{t.sample}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Prodotti in cassa">
        <TileDemo />
      </Section>

      <Section title="Pulsanti">
        <div className="flex flex-wrap items-center gap-3">
          <Button size="xl">Conferma vendita</Button>
          <Button size="lg">Contanti</Button>
          <Button size="lg" variant="secondary">
            SumUp
          </Button>
          <Button variant="outline">Annulla</Button>
          <Button variant="ghost">Svuota carrello</Button>
          <Button variant="destructive">Annulla vendita</Button>
          <Button disabled>Non disponibile</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Saldo</Badge>
          <Badge variant="secondary">Candele di soia</Badge>
          <Badge variant="outline">Home Spray</Badge>
        </div>
      </Section>

      <Section title="Campi">
        <div className="grid max-w-xl gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="ricevuto">Contanti ricevuti</Label>
            <Input id="ricevuto" inputMode="decimal" placeholder="50,00" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sconto">Sconto sulla riga</Label>
            <Input id="sconto" inputMode="decimal" placeholder="10%" aria-invalid />
            <p className="text-sm text-mattone">Lo sconto non può superare il prezzo.</p>
          </div>
        </div>
      </Section>

      <Section title="Avvisi">
        <div className="flex max-w-2xl flex-col gap-3">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-md bg-mattone px-4 py-3 text-white"
          >
            <WifiOff aria-hidden className="mt-0.5 size-5 shrink-0" />
            <p>
              <span className="font-semibold">Senza rete.</span> Le vendite sono bloccate finché il
              Mac non torna online. Prova l&apos;hotspot del telefono.
            </p>
          </div>
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-md border border-ambra/30 bg-ambra-chiara px-4 py-3"
          >
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-ambra" />
            <p className="min-w-0 flex-1">
              <span className="font-semibold">Ordine online #2481:</span> metti da parte 1 Ambra per
              Giulia R. A casa non ce ne sono.
            </p>
            <Button size="sm" variant="outline" className="bg-white">
              Messo da parte
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Totale">
        <div className="flex max-w-sm flex-col gap-3 rounded-lg border border-linea bg-card p-5">
          <dl className="flex flex-col gap-2 text-base">
            <div className="flex justify-between">
              <dt>2 × Ambra</dt>
              <dd>{formatEuro(4800)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>1 × Té Matcha</dt>
              <dd>{formatEuro(1400)}</dd>
            </div>
            <div className="flex justify-between text-salvia-scura">
              <dt>Sconto 10% su Té Matcha</dt>
              <dd>−{formatEuro(140)}</dd>
            </div>
          </dl>
          <div className="flex items-baseline justify-between border-t border-linea pt-3">
            <span className="font-medium">Totale</span>
            <span className="text-3xl font-semibold">{formatEuro(6060)}</span>
          </div>
          <Button size="xl" className="w-full">
            Conferma vendita
          </Button>
        </div>
      </Section>
    </div>
  );
}
