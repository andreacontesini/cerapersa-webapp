"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ProductTile } from "@/components/pos/product-tile";

const DEMO = [
  { id: 1222, name: "Panettone", priceCents: 2400, eventStock: 7 },
  { id: 1109, name: "Ambra", priceCents: 2400, eventStock: 3 },
  { id: 203, name: "Miele", priceCents: 2400, eventStock: 1 },
  { id: 1018, name: "Cacao", priceCents: 2400, eventStock: 0 },
  { id: 1081, name: "Té Matcha", priceCents: 1400, eventStock: 12 },
  {
    id: 1228,
    name: "Prodotto di test cassa",
    priceCents: 1800,
    regularPriceCents: 3200,
    onSale: true,
    eventStock: 2,
  },
  { id: 964, name: "Palo Santo (3pz)", priceCents: 500, eventStock: null },
] as const;

export function TileDemo() {
  const [cart, setCart] = useState<Record<number, number>>({});
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
        {DEMO.map((p) => (
          <ProductTile
            key={p.id}
            {...p}
            inCart={cart[p.id] ?? 0}
            onSelect={() => {
              setCart((c) => ({ ...c, [p.id]: (c[p.id] ?? 0) + 1 }));
              toast.success(`${p.name} aggiunto al carrello`);
            }}
          />
        ))}
      </div>
      <p className="text-muted-foreground text-sm">
        Prova a cliccare: i pezzi disponibili scendono man mano che finiscono nel carrello.
      </p>
    </div>
  );
}
