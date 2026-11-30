"use client";

import { toast } from "sonner";
import { progressState } from "@/lib/progress";

/** Sotto questa durata non compare nulla: niente lampi per le operazioni veloci. */
const SHOW_AFTER_MS = 500;
const TICK_MS = 100;

function ProgressLine({ elapsedMs, expectedMs }: { elapsedMs: number; expectedMs: number }) {
  const s = progressState(elapsedMs, expectedMs);
  return (
    <span className="flex flex-col gap-1.5">
      <span className="tabular-nums">
        {s.elapsed} · {s.remaining}
      </span>
      <span aria-hidden className="block h-1 w-full overflow-hidden rounded-full bg-linea">
        <span
          className="block h-full rounded-full bg-primary transition-[width] duration-100 ease-linear"
          style={{ width: `${Math.round(s.ratio * 100)}%` }}
        />
      </span>
    </span>
  );
}

/**
 * Esegue un'operazione mostrando, se dura più di mezzo secondo, un avviso con
 * il tempo trascorso e una stima di quanto manca. L'avviso sparisce alla fine:
 * l'esito (successo o errore) lo mostra chi chiama.
 */
export async function withProgress<T>(
  label: string,
  expectedMs: number,
  run: () => Promise<T>,
): Promise<T> {
  const start = performance.now();
  let id: string | number | undefined;
  const tick = () => {
    const elapsedMs = performance.now() - start;
    if (elapsedMs < SHOW_AFTER_MS) return;
    id = toast.loading(label, {
      id,
      description: <ProgressLine elapsedMs={elapsedMs} expectedMs={expectedMs} />,
      duration: Infinity,
    });
  };
  const timer = setInterval(tick, TICK_MS);
  try {
    return await run();
  } finally {
    clearInterval(timer);
    if (id !== undefined) toast.dismiss(id);
  }
}
