"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Al massimo un aggiornamento ogni tanti ms (focus e visibilitychange arrivano insieme). */
const MIN_GAP_MS = 2000;

/**
 * Ricarica i dati della pagina quando si torna sulla finestra: un'altra finestra, il telefono o
 * l'app del Dock rimasta aperta possono aver cambiato magazzino, formule o produzione.
 * Lo stato dei campi in modifica resta com'è (router.refresh non smonta i componenti).
 */
export function RefreshOnFocus() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const update = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - last < MIN_GAP_MS) return;
      last = now;
      router.refresh();
    };
    // pageshow: pagina ripresa dalla cache del browser (Indietro, app riaperta)
    const onShow = (e: PageTransitionEvent) => e.persisted && update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", onShow);
    };
  }, [router]);
  return null;
}
