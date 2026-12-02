"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

/**
 * A ogni cambio di pagina si riparte dall'alto (telefono e Mac). Next.js porta in vista solo il
 * pezzo di pagina che cambia, e con l'intestazione fissa non sempre si arriva in cima.
 */
export function ScrollToTop() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}
