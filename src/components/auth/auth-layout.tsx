import { Logo } from "@/components/brand/logo";

/**
 * Impaginazione delle pagine fuori dalla cassa (accesso, primo avvio, blocco):
 * colonna centrata, comoda anche sul telefono.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main
      data-app-page
      className="flex flex-1 flex-col items-center justify-center px-5 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex w-full max-w-sm flex-col gap-7">
        <div className="flex flex-col items-center gap-5 text-center">
          <Logo variant="stacked" className="h-16 text-antracite" />
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold">{title}</h1>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
        </div>
        <div className="rounded-xl border border-linea bg-card p-5 shadow-sm sm:p-6">
          {children}
        </div>
        {footer ? (
          <div className="flex flex-col items-center gap-2 text-center text-xs text-muted-foreground">
            {footer}
          </div>
        ) : null}
      </div>
    </main>
  );
}
