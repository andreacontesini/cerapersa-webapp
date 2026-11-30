"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Stato della rete del Mac. Il controllo completo (WooCommerce raggiungibile) arriva allo Step 6. */
export function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

export function ConnectionStatus() {
  const online = useOnline();
  return (
    <span
      role="status"
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium",
        online ? "text-salvia-scura" : "bg-mattone text-white",
      )}
    >
      <span
        aria-hidden
        className={cn("size-2 rounded-full", online ? "bg-salvia-scura" : "bg-white")}
      />
      {online ? "Online" : "Senza rete"}
    </span>
  );
}
