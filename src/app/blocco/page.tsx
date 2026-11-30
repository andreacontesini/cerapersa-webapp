import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { logout } from "@/app/login/actions";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { UnlockForm } from "./unlock-form";

export const metadata: Metadata = { title: "Cassa bloccata" };

export default async function BloccoPage({ searchParams }: PageProps<"/blocco">) {
  const { next } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <div className="flex flex-col items-center gap-4">
          <Logo variant="stacked" className="h-20 text-antracite" />
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Lock aria-hidden className="size-3.5" />
            Cassa bloccata
          </p>
        </div>
        <div className="rounded-lg border border-linea bg-card p-5">
          <UnlockForm next={typeof next === "string" ? next : undefined} />
        </div>
        <form action={logout} className="flex justify-center">
          <Button type="submit" variant="ghost" size="xs" className="text-muted-foreground">
            Esci dalla cassa
          </Button>
        </form>
      </div>
    </main>
  );
}
