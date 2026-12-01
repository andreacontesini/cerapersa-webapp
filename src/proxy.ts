import { NextResponse, type NextRequest } from "next/server";
import { EnvError, getAuthEnv } from "@/lib/env";
import { readSession, SESSION_COOKIE } from "@/lib/auth/session";

/**
 * Primo controllo su ogni richiesta: solo firma e scadenza del cookie (niente database).
 * Che l'utente esista ancora e che non abbia cambiato password lo verificano pagine, API e
 * azioni leggendo D1 (lib/auth/server.ts).
 */

const LOCK_PAGE = "/blocco";
const SETUP_PAGE = "/benvenuto";
const isWebhook = (pathname: string) => pathname.startsWith("/api/webhooks/");

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  let secret;
  try {
    secret = getAuthEnv().SESSION_SECRET;
  } catch (e) {
    // Configurazione mancante: meglio bloccare tutto che lasciare la cassa aperta
    const message = e instanceof EnvError ? e.message : "Configurazione non valida";
    console.error(message);
    return new NextResponse(message, { status: 500 });
  }

  const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value, secret);
  const redirectTo = (path: string, next?: string) => {
    const url = new URL(path, request.url);
    if (next && next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  };
  const apiError = (error: string, status: number) =>
    NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

  if (isWebhook(pathname)) return NextResponse.next();

  // Primo avvio: solo la creazione del primo account
  if (session?.kind === "setup") {
    if (pathname === SETUP_PAGE || pathname === "/login") return NextResponse.next();
    if (pathname.startsWith("/api/")) return apiError("Accesso richiesto", 401);
    return redirectTo(SETUP_PAGE);
  }

  if (session?.kind === "user") {
    // Cassa bloccata: solo la schermata di blocco e l'accesso (per cambiare operatore)
    if (session.locked) {
      if (pathname === LOCK_PAGE || pathname === "/login") return NextResponse.next();
      if (pathname.startsWith("/api/")) return apiError("Cassa bloccata", 423);
      return redirectTo(LOCK_PAGE, pathname + search);
    }
    if (pathname === SETUP_PAGE) return redirectTo("/");
    // /login resta raggiungibile: se la sessione non vale più (password cambiata altrove)
    // la pagina mostra il modulo, altrimenti rimanda alla cassa
    return NextResponse.next();
  }

  // Nessuna sessione valida
  if (pathname === "/login") return NextResponse.next();
  if (pathname.startsWith("/api/")) return apiError("Accesso richiesto", 401);
  const next = pathname === LOCK_PAGE || pathname === SETUP_PAGE ? "/" : pathname + search;
  return redirectTo("/login", next);
}

export const config = {
  // Tutto tranne i file statici. Manifest e icone dell'app senza login: il browser li scarica
  // senza cookie per installare l'app (Dock del Mac, schermata Home)
  matcher: [
    "/((?!_next/static|_next/image|icon.svg|brand/|icons/|apple-touch-icon.png|manifest.webmanifest|robots.txt).*)",
  ],
};
