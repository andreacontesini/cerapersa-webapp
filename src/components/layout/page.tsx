import { cn } from "@/lib/utils";

/**
 * Scala degli spazi delle pagine (Step 37), tranne la Cassa che ha il suo schermo:
 * - fra sezioni della pagina: 24 px sul telefono, 32 px dal tablet (`Page`)
 * - fra titolo di sezione e contenuto: 12 px (`Section`)
 * - dentro i riquadri: 16 px, 20 px dal tablet per le schede grandi (`CARD_PADDING`)
 * - fra elementi diversi dentro un riquadro: 12 px; righe degli elenchi almeno `py-2.5`
 * - testo che va insieme (titolo e sottotitolo): 2–6 px
 */

/** Margine interno delle schede grandi (moduli, riquadri di sezione). */
export const CARD_PADDING = "p-4 md:p-5";

/** Contenitore della pagina: sezioni una sotto l'altra con lo stesso ritmo. */
export function Page({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("flex w-full flex-col gap-6 md:gap-8", className)}>{children}</div>;
}

/** Titolo della pagina con descrizione e, a destra, eventuali azioni. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}
    >
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-semibold">{title}</h1>
        {description ? (
          <div className="max-w-prose text-sm text-muted-foreground">{description}</div>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </header>
  );
}

/** Sezione con titolo: 12 px fra il titolo e il contenuto. */
export function Section({
  title,
  description,
  actions,
  id,
  className,
  children,
  ...rest
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  id?: string;
  className?: string;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  const headingId = id ? `${id}-titolo` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn("flex flex-col gap-3", className)}
      {...rest}
    >
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={headingId} className="text-base font-semibold">
            {title}
          </h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
