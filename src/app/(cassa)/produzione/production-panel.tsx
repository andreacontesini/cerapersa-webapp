"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CostItem } from "@/lib/costs";
import type { ProductionRow } from "@/lib/materials-repo";
import { ProductionForm, RecentProductions, type FormulaOption } from "./production-form";

/** "Ho prodotto…": modulo della produzione e ultime produzioni, aperti al clic. */
export function ProductionPanel({
  formulas,
  fragrances,
  recent,
}: {
  formulas: FormulaOption[];
  fragrances: CostItem[];
  recent: ProductionRow[];
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button className="max-sm:h-11 max-sm:w-full" onClick={() => setOpen(true)}>
          Ho prodotto…
        </Button>
        <p className="text-xs text-muted-foreground">
          Registra cosa hai fatto: le materie prime usate si tolgono dalle giacenze.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <ProductionForm formulas={formulas} fragrances={fragrances} onClose={() => setOpen(false)} />
      {recent.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">Ultime produzioni</p>
          <RecentProductions rows={recent} />
        </div>
      ) : null}
    </div>
  );
}
