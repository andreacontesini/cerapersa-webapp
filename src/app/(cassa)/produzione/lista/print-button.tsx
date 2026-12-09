"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Stampa o, da Safari, "Esporta come PDF". */
export function PrintButton() {
  return (
    <Button className="max-sm:h-11 print:hidden" onClick={() => window.print()}>
      <Printer aria-hidden /> Stampa / salva PDF
    </Button>
  );
}
