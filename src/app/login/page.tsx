import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/auth-layout";
import { getSessionUser } from "@/lib/auth/server";
import { LAST_USER_COOKIE, safeNextPath } from "@/lib/auth/session";
import { hasUsers } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";
import { getAuthEnv } from "@/lib/env";
import { entryPath } from "@/lib/start-page";
import { FirstRunForm, LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Accesso" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const nextPath = typeof next === "string" ? next : undefined;

  // Già dentro (sessione valida e non bloccata): niente modulo
  const user = await getSessionUser();
  if (user && !user.locked) {
    redirect(
      user.must_change_password
        ? "/primo-accesso"
        : await entryPath(getDb(), safeNextPath(nextPath)),
    );
  }

  if (!(await hasUsers(getDb()))) {
    const configured = Boolean(getAuthEnv().APP_PASSWORD);
    return (
      <AuthLayout
        title="Benvenuti nella cassa"
        subtitle="Primo avvio: ognuno avrà il proprio nome utente e la propria password."
      >
        {configured ? (
          <FirstRunForm />
        ) : (
          <p className="text-sm">
            Non ci sono ancora utenti. Crea il primo dal Mac con{" "}
            <code className="rounded bg-muted px-1">npm run user:password -- nome --create</code>{" "}
            (istruzioni nel README).
          </p>
        )}
      </AuthLayout>
    );
  }

  const lastUser = (await cookies()).get(LAST_USER_COOKIE)?.value;
  return (
    <AuthLayout
      title={user?.locked ? "Cambia operatore" : "Accedi alla cassa"}
      subtitle={
        user?.locked
          ? `La cassa è bloccata da ${user.display_name}. Entra con il tuo account.`
          : "Cerapersa – Cassa eventi"
      }
      footer={<p>Password dimenticata? Si reimposta dal Mac (istruzioni nel README).</p>}
    >
      <LoginForm next={nextPath} lastUser={user?.locked ? undefined : lastUser} />
    </AuthLayout>
  );
}
