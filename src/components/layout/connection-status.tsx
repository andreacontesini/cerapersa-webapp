"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { useConnection } from "@/stores/connection";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Rete del Mac. */
export function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

/** Rete del Mac e WooCommerce raggiungibile (verificato dalla cassa a ogni sincronizzazione). */
export function useCanSell() {
  const online = useOnline();
  const wooOk = useConnection((s) => s.wooOk);
  return { online, wooOk, canSell: online && wooOk !== false };
}

export function ConnectionStatus() {
  const { online, wooOk } = useCanSell();
  const problem = !online ? "Senza rete" : wooOk === false ? "WooCommerce non risponde" : null;
  return (
    <span
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        problem ? "bg-mattone text-white" : "text-salvia-scura",
      )}
    >
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", problem ? "bg-white" : "bg-salvia-scura")}
      />
      {problem ?? "Online"}
    </span>
  );
}
