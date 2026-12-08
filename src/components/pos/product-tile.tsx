import { ArrowUpRight } from "lucide-react";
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
  /** Pagina del prodotto sul sito: iconcina nell'angolo che la apre in una nuova scheda */
  productUrl?: string | null;
  /** Vendita diretta: i pezzi sono quelli in magazzino, non al banco */
  direct?: boolean;
  /** Vendita diretta: pezzi messi da parte nelle prenotazioni (già fuori dalla giacenza) */
  reserved?: number;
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
  productUrl,
  direct = false,
  reserved = 0,
}: ProductTileProps) {
  const available = eventStock === null ? null : Math.max(0, eventStock - inCart);
  const soldOut = available === 0;
  const stockLabel =
    available === null
      ? "Sempre disponibile"
      : soldOut
        ? eventStock === 0
          ? direct
            ? "Esaurito"
            : "Finito al banco"
          : "Tutti nel carrello"
        : direct
          ? `${available} disponibili`
          : `${available} al banco`;

  const tile = (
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
            productUrl && "pr-7",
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
          {available === 1 ? (direct ? "Ultimo pezzo" : "Ultimo pezzo al banco") : stockLabel}
          {reserved > 0 ? (
            <span className="font-normal text-ambra">
              {" "}
              · {reserved} {reserved === 1 ? "prenotato" : "prenotati"}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );

  if (!productUrl) return tile;
  // Link separato dal pulsante (non annidato): toccarlo apre il sito e non aggiunge al carrello
  return (
    // flex: il pulsante si allunga come le altre schede della riga
    <div className="relative flex">
      {tile}
      <a
        href={productUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Vedi ${name} sul sito (si apre in una nuova scheda)`}
        title="Vedi sul sito"
        className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-md text-muted-foreground/70 transition-colors outline-none hover:bg-black/[0.05] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <ArrowUpRight aria-hidden className="size-4" />
      </a>
    </div>
  );
}
