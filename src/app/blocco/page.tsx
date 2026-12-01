import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/login/actions";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth/server";
import { UnlockForm } from "./unlock-form";

export const metadata: Metadata = { title: "Cassa bloccata" };
export const dynamic = "force-dynamic";

export default async function BloccoPage({ searchParams }: PageProps<"/blocco">) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.locked) redirect("/");
  const { next } = await searchParams;
  const nextPath = typeof next === "string" ? next : undefined;
  const otherLogin = `/login${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""}`;
  return (
    <AuthLayout
      title="Cassa bloccata"
      subtitle={
        <span className="inline-flex items-center gap-1.5">
          <Lock aria-hidden className="size-3.5" />
          Bloccata da {user.display_name}
        </span>
      }
      footer={
        <>
          <Link href={otherLogin} className="text-sm font-medium text-foreground underline">
            Entra con un altro account
          </Link>
          <form action={logout}>
            <Button type="submit" variant="ghost" size="xs" className="text-muted-foreground">
              Esci dalla cassa
            </Button>
          </form>
        </>
      }
    >
      <UnlockForm next={nextPath} username={user.username} />
    </AuthLayout>
  );
}
