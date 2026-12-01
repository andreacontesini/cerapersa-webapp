import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/auth-layout";
import { getSessionUser } from "@/lib/auth/server";
import { OwnPasswordForm } from "./own-password-form";

export const metadata: Metadata = { title: "Scegli la tua password" };
export const dynamic = "force-dynamic";

export default async function PrimoAccessoPage() {
  const user = await getSessionUser();
  if (!user || user.locked) redirect("/login");
  if (!user.must_change_password) redirect("/");
  return (
    <AuthLayout
      title={`Ciao ${user.display_name}`}
      subtitle="Sei entrato con una password provvisoria: scegli la tua. Se vuoi, cambia anche il nome utente."
    >
      <OwnPasswordForm username={user.username} />
    </AuthLayout>
  );
}
