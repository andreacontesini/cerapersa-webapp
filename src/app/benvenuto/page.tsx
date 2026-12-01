import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/auth-layout";
import { getSession } from "@/lib/auth/server";
import { hasUsers } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";
import { FirstAccountForm } from "./first-account-form";

export const metadata: Metadata = { title: "Crea il tuo account" };
export const dynamic = "force-dynamic";

export default async function BenvenutoPage() {
  if ((await getSession())?.kind !== "setup" || (await hasUsers(getDb()))) redirect("/login");
  return (
    <AuthLayout
      title="Crea il tuo account"
      subtitle="Nome utente e password sono solo tuoi. Dopo potrai creare l'account dell'altro operatore."
    >
      <FirstAccountForm />
    </AuthLayout>
  );
}
