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
        "group flex min-h-32 w-full flex-col justify-between gap-3 rounded-lg border border-linea bg-card p-3.5 text-left transition-[border-color,box-shadow,transform] duration-150 max-md:min-h-24 max-md:gap-2 max-md:p-3",
        "shadow-[0_1px_2px_rgb(59_55_56/0.05)] hover:border-salvia hover:shadow-[0_2px_8px_rgb(59_55_56/0.08)] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none active:scale-[0.98]",
        "disabled:cursor-not-allowed disabled:bg-muted disabled:shadow-none disabled:active:scale-100",
      )}
    >
      <span className="flex flex-col gap-1">
        <span
          className={cn(
            "text-md leading-snug font-medium",
            soldOut ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {name}
        </span>
        <span className="flex items-baseline gap-2 text-base">
          <span className={cn(soldOut ? "text-muted-foreground" : "text-foreground")}>
            {formatEuro(priceCents)}
          </span>
          {onSale && regularPriceCents && regularPriceCents > priceCents ? (
            <span className="text-xs text-muted-foreground line-through">
              {formatEuro(regularPriceCents)}
            </span>
          ) : null}
        </span>
      </span>

      <span className="flex flex-col gap-2">
        {available === null ? (
          <span aria-hidden className="h-1.5 rounded-full bg-salvia" />
        ) : (
          <StockSegments count={available} />
        )}
        <span
          className={cn(
            "text-xs",
            soldOut
              ? "text-muted-foreground"
              : available === 1
                ? "font-medium text-ambra"
                : "text-muted-foreground",
          )}
        >
          {available === 1 ? "Ultimo pezzo al banco" : stockLabel}
        </span>
      </span>
    </button>
  );
}
