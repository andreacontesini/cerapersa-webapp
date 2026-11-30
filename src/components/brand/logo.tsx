import { cn } from "@/lib/utils";

const SOURCES = {
  horizontal: { src: "/brand/logo-horizontal.svg", ratio: 353.8 / 59.3 },
  stacked: { src: "/brand/logo-stacked.svg", ratio: 200 / 112.4 },
} as const;

/**
 * Logo Cera Persa. Prende il colore del testo (`text-*`): il file SVG è usato come maschera,
 * così resta in cache e non appesantisce le pagine.
 */
export function Logo({
  variant = "horizontal",
  className,
}: {
  variant?: keyof typeof SOURCES;
  className?: string;
}) {
  const { src, ratio } = SOURCES[variant];
  return (
    <span
      role="img"
      aria-label="Cera Persa"
      className={cn("inline-block bg-current", className)}
      style={{
        aspectRatio: ratio,
        maskImage: `url(${src})`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "left center",
      }}
    />
  );
}
