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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-linea flex flex-col gap-4 border-t pt-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function StilePage() {
  return (
    <div className="flex max-w-5xl flex-col gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Stile della cassa</h1>
        <p className="text-muted-foreground max-w-prose">
          Colori, caratteri e componenti di base, presi dal sito cera-persa.it. Tutte le schermate
          della cassa useranno questi elementi.
        </p>
      </header>

      <Section title="Logo">
        <div className="flex flex-wrap items-end gap-10">
          <Logo className="text-antracite h-8" />
          <Logo variant="stacked" className="text-antracite h-20" />
          <div className="bg-antracite rounded-xl px-6 py-5">
            <Logo className="text-crema h-6" />
          </div>
          <Logo className="text-salvia-scura h-6" />
        </div>
      </Section>

      <Section title="Colori">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
          {COLORS.map((c) => (
            <li key={c.hex} className="flex items-center gap-3">
              <span className={`border-linea size-12 shrink-0 rounded-xl border ${c.className}`} />
              <span className="flex flex-col">
                <span className="font-medium">{c.name}</span>
                <span className="text-muted-foreground text-sm">
                  {c.hex}, {c.use.toLowerCase()}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Caratteri">
        <div className="flex flex-col gap-3">
          <p className="text-3xl font-semibold tracking-tight">Mercatino di Natale a Bergamo</p>
          <p className="text-xl font-medium">Candele di soia</p>
          <p className="max-w-prose">
            Poppins, il carattere del sito, in tre pesi. Le cifre hanno tutte la stessa larghezza,
            così prezzi e totali restano allineati in colonna.
          </p>
          <p className="text-muted-foreground text-sm">Testo secondario per note e dettagli.</p>
          <p className="text-5xl font-semibold tracking-tight">{formatEuro(11250)}</p>
        </div>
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
            <p className="text-mattone text-sm">Lo sconto non può superare il prezzo.</p>
          </div>
        </div>
      </Section>

      <Section title="Avvisi">
        <div className="flex max-w-2xl flex-col gap-3">
          <div
            role="alert"
            className="bg-mattone flex items-start gap-3 rounded-xl px-4 py-3 text-white"
          >
            <WifiOff aria-hidden className="mt-0.5 size-5 shrink-0" />
            <p>
              <span className="font-semibold">Senza rete.</span> Le vendite sono bloccate finché il
              Mac non torna online. Prova l&apos;hotspot del telefono.
            </p>
          </div>
          <div
            role="alert"
            className="border-ambra/30 bg-ambra-chiara flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3"
          >
            <TriangleAlert aria-hidden className="text-ambra size-5 shrink-0" />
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
        <div className="border-linea bg-card flex max-w-sm flex-col gap-3 rounded-2xl border p-5">
          <dl className="flex flex-col gap-2 text-[15px]">
            <div className="flex justify-between">
              <dt>2 × Ambra</dt>
              <dd>{formatEuro(4800)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>1 × Té Matcha</dt>
              <dd>{formatEuro(1400)}</dd>
            </div>
            <div className="text-salvia-scura flex justify-between">
              <dt>Sconto 10% su Té Matcha</dt>
              <dd>−{formatEuro(140)}</dd>
            </div>
          </dl>
          <div className="border-linea flex items-baseline justify-between border-t pt-3">
            <span className="font-medium">Totale</span>
            <span className="text-4xl font-semibold tracking-tight">{formatEuro(6060)}</span>
          </div>
          <Button size="xl" className="w-full">
            Conferma vendita
          </Button>
        </div>
      </Section>
    </div>
  );
}
