"use client";

import { useEffect } from "react";

/** ⌘⇧R: in Chrome ricarica la pagina, in Safari (e nell'app dal Dock) apre la modalità Lettura. */
export const isReaderShortcut = (
  e: Pick<KeyboardEvent, "metaKey" | "shiftKey" | "altKey" | "ctrlKey" | "code" | "key">,
) =>
  e.metaKey &&
  e.shiftKey &&
  !e.altKey &&
  !e.ctrlKey &&
  (e.code === "KeyR" || e.key.toLowerCase() === "r");

/**
 * La modalità Lettura non serve nella cassa (pagine senza pulsanti) e non si può spegnere: si
 * ferma la sua scorciatoia, che la pagina riceve prima del menu, e si ricarica la pagina come
 * farebbe Chrome. Resta solo la voce di menu Vista → Mostra modalità Lettura.
 */
export function ReaderShortcut() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isReaderShortcut(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) window.location.reload();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);
  return null;
}
