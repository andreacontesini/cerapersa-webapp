"use client";

import { useEffect, useRef, useState } from "react";

/** Frasi che ruotano durante il caricamento. */
export const BOOT_MESSAGES = [
  "Accendo gli stoppini…",
  "Sciolgo la cera…",
  "Spolvero il banco…",
  "Chiedo al negozio online come sta…",
  "Annuso le fragranze, solo un attimo…",
  "Preparo il sorriso per i clienti…",
];

/** Durata minima della schermata, contata dall'apertura della pagina. */
const MIN_MS = 4000;
/** Ultimo tratto della barra, da quando la pagina è pronta. */
const FINISH_MS = 450;
/** Se qualcosa va storto la schermata non resta per sempre. */
const MAX_MS = 20000;
const MESSAGE_MS = 1300;

/**
 * Pagina finale pronta: una pagina vera (cassa o accesso) e non più lo scheletro di
 * caricamento. Durante un reindirizzamento resta lo scheletro, quindi si aspetta ancora.
 */
function pageReady() {
  return (
    document.querySelector("[data-app-page]") !== null &&
    document.querySelector("[data-boot-wait]") === null
  );
}

/**
 * Schermata di avvio: copre l'app all'apertura (browser o app nel Dock) con
 * percentuale e frasi, e sparisce quando la pagina giusta è già pronta sotto.
 * Prima che parta il JavaScript la percentuale avanza solo con il CSS (globals.css).
 */
export function BootSplash() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Riparte dal punto raggiunto dall'animazione CSS, poi la guida il JavaScript
    const start = Number.parseFloat(getComputedStyle(root).getPropertyValue("--boot-p")) || 0;
    root.style.animation = "none";
    let p = start;
    let readyAt: number | null = null;
    let readyP = 0;
    let frame = 0;

    const set = (value: number) => {
      p = value;
      const shown = Math.round(value);
      root.style.setProperty("--boot-p", String(shown));
      root.setAttribute("aria-valuenow", String(shown));
    };

    const tick = () => {
      const now = performance.now();
      if (readyAt === null && (pageReady() || now > MAX_MS)) {
        readyAt = now;
        readyP = p;
      }
      if (readyAt === null) {
        // In attesa: si avvicina al 90% senza arrivarci
        set(Math.max(p, 90 * (1 - Math.exp(-now / 2200))));
      } else {
        // Pronta: fino al 100% entro il minimo di 4 secondi (o in un attimo se già passati)
        const end = Math.max(MIN_MS, readyAt + FINISH_MS);
        const k = Math.min(1, (now - readyAt) / (end - readyAt));
        set(readyP + (100 - readyP) * k);
        if (k >= 1) {
          setLeaving(true);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const rotate = setInterval(() => setMessage((m) => (m + 1) % BOOT_MESSAGES.length), MESSAGE_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(rotate);
    };
  }, []);

  if (gone) return null;
  return (
    <div
      ref={rootRef}
      role="progressbar"
      aria-label="Caricamento della cassa"
      aria-valuemin={0}
      aria-valuemax={100}
      className="boot-splash fixed inset-0 z-[100] flex flex-col items-center justify-center gap-8 bg-crema px-6 text-antracite transition-opacity duration-300 data-[leaving=true]:pointer-events-none data-[leaving=true]:opacity-0"
      data-leaving={leaving}
      onTransitionEnd={(e) => {
        if (leaving && e.target === e.currentTarget) setGone(true);
      }}
    >
      <div className="flex w-full max-w-64 flex-col items-center gap-3">
        <span className="boot-splash-pct text-sm font-medium tabular-nums" aria-hidden />
        <div className="h-1 w-full overflow-hidden rounded-full bg-linea">
          <div className="boot-splash-bar h-full origin-left rounded-full bg-antracite" />
        </div>
        <p
          key={message}
          className="h-5 text-sm text-muted-foreground animate-in fade-in duration-300"
        >
          {BOOT_MESSAGES[message]}
        </p>
      </div>
    </div>
  );
}
