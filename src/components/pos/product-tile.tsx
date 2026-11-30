import { formatEuro } from "@/lib/money";
import { cn } from "@/lib/utils";

const MAX_SEGMENTS = 10;

export interface ProductTileProps {
  name: string;
  priceCents: number;
  regularPriceCents?: number;
  onSale?: boolean;
  /** Pezzi al banco; null = giacenza non gestita (sempre vendibile) */
  eventStock: number | null;
  /** Pezzi già nel carrello (si sottraggono a quelli disponibili) */
  inCart?: number;
  onSelect?: () => void;
}

/** Pezzi al banco: un segmento per pezzo, così si vede subito cosa sta finendo. */
function StockSegments({ count }: { count: number }) {
  const shown = Math.min(count, MAX_SEGMENTS);
  return (
    <span aria-hidden className="flex h-1.5 gap-1">
      {Array.from({ length: MAX_SEGMENTS }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-full flex-1 rounded-full",
            i < shown ? (count === 1 ? "bg-ambra" : "bg-salvia-scura") : "bg-linea",
          )}
        />
      ))}
    </span>
  );
}

export function ProductTile({
  name,
  priceCents,
  regularPriceCents,
  onSale,
  eventStock,
  inCart = 0,
  onSelect,
}: ProductTileProps) {
  const available = eventStock === null ? null : Math.max(0, eventStock - inCart);
  const soldOut = available === 0;
  const stockLabel =
    available === null
      ? "Sempre disponibile"
      : soldOut
        ? eventStock === 0
          ? "Finito al banco"
          : "Tutti nel carrello"
        : `${available} al banco`;

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={soldOut}
      className={cn(
        "group border-linea bg-card flex min-h-36 w-full flex-col justify-between gap-4 rounded-2xl border p-4 text-left transition-[border-color,transform]",
        "hover:border-salvia focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none active:scale-[0.98]",
        "disabled:bg-muted disabled:cursor-not-allowed disabled:active:scale-100",
      )}
    >
      <span className="flex flex-col gap-1">
        <span
          className={cn(
            "text-[17px] leading-snug font-medium",
            soldOut ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {name}
        </span>
        <span className="flex items-baseline gap-2 text-[15px]">
          <span className={cn(soldOut ? "text-muted-foreground" : "text-foreground")}>
            {formatEuro(priceCents)}
          </span>
          {onSale && regularPriceCents && regularPriceCents > priceCents ? (
            <span className="text-muted-foreground text-sm line-through">
              {formatEuro(regularPriceCents)}
            </span>
          ) : null}
        </span>
      </span>

      <span className="flex flex-col gap-2">
        {available === null ? (
          <span aria-hidden className="bg-salvia h-1.5 rounded-full" />
        ) : (
          <StockSegments count={available} />
        )}
        <span
          className={cn(
            "text-sm",
            soldOut
              ? "text-muted-foreground"
              : available === 1
                ? "text-ambra font-medium"
                : "text-muted-foreground",
          )}
        >
          {available === 1 ? "Ultimo pezzo al banco" : stockLabel}
        </span>
      </span>
    </button>
  );
}
