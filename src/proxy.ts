import { NextResponse, type NextRequest } from "next/server";
import { EnvError, getAuthEnv } from "@/lib/env";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

/** Percorsi raggiungibili senza login. Il webhook è protetto dalla sua firma (Step 9). */
const isPublic = (pathname: string) =>
  pathname === "/login" || pathname.startsWith("/api/webhooks/");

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

  const loggedIn = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value, secrets);

  if (pathname === "/login" && loggedIn) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (loggedIn || isPublic(pathname)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Accesso richiesto" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Tutto tranne i file statici
  matcher: ["/((?!_next/static|_next/image|icon.svg|brand/|robots.txt).*)"],
};
