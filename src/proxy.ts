import { NextResponse, type NextRequest } from "next/server";
import { EnvError, getAuthEnv } from "@/lib/env";
import { readSessionState, SESSION_COOKIE } from "@/lib/auth/session";

/** Percorsi raggiungibili senza login. Il webhook è protetto dalla sua firma. */
const isPublic = (pathname: string) =>
  pathname === "/login" || pathname.startsWith("/api/webhooks/");

const LOCK_PAGE = "/blocco";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  let secrets;
  try {
    const env = getAuthEnv();
    secrets = { password: env.APP_PASSWORD, secret: env.SESSION_SECRET };
  } catch (e) {
    // Configurazione mancante: meglio bloccare tutto che lasciare la cassa aperta
    const message = e instanceof EnvError ? e.message : "Configurazione non valida";
    console.error(message);
    return new NextResponse(message, { status: 500 });
  }

  const state = await readSessionState(request.cookies.get(SESSION_COOKIE)?.value, secrets);
  const redirectTo = (path: string, next?: string) => {
    const url = new URL(path, request.url);
    if (next && next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  };

  // Cassa bloccata: solo la schermata di blocco (e il login), il resto è inaccessibile
  if (state === "locked") {
    if (pathname === LOCK_PAGE || pathname === "/login" || pathname.startsWith("/api/webhooks/")) {
      return NextResponse.next();
    }
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Cassa bloccata" },
        { status: 423, headers: { "Cache-Control": "no-store" } },
      );
    }
    return redirectTo(LOCK_PAGE, pathname + search);
  }

  if (state === "unlocked") {
    if (pathname === "/login" || pathname === LOCK_PAGE) return redirectTo("/");
    return NextResponse.next();
  }

  // Nessuna sessione valida
  if (isPublic(pathname)) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Accesso richiesto" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  return redirectTo("/login", pathname === LOCK_PAGE ? "/" : pathname + search);
}

export const config = {
  // Tutto tranne i file statici
  matcher: ["/((?!_next/static|_next/image|icon.svg|brand/|robots.txt).*)"],
};
