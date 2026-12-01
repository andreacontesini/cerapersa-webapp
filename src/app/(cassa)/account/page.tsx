import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/server";
import { listUsers } from "@/lib/auth/users-repo";
import { getDb } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";
import { AddOperatorForm, MyAccountForm } from "./account-forms";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const me = await requireUser();
  const [users, { benvenuto }] = await Promise.all([listUsers(getDb()), searchParams]);
  const others = users.filter((u) => u.id !== me.id);

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Account</h1>
        <p className="text-sm text-muted-foreground">
          Le vendite, gli annullamenti e le spese registrano chi li ha fatti.
        </p>
      </header>

      {benvenuto && others.length === 0 ? (
        <p className="rounded-md border border-salvia/60 bg-salvia-chiara px-4 py-3 text-sm">
          <span className="font-semibold">Account creato, benvenuto {me.display_name}.</span> La
          password comune non vale più: crea qui sotto l&apos;account dell&apos;altro operatore.
        </p>
      ) : null}

      <section className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-5">
        <h2 className="text-sm font-semibold">Il mio account</h2>
        <MyAccountForm displayName={me.display_name} username={me.username} />
      </section>

      <section className="flex flex-col gap-4 rounded-lg border border-linea bg-card p-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-semibold">Operatori</h2>
          <p className="text-xs text-muted-foreground">
            Chi viene aggiunto entra con una password provvisoria e al primo accesso sceglie la sua.
          </p>
        </div>
        <ul className="flex flex-col divide-y divide-linea">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <p className="text-sm">
                <span className="font-medium">{u.display_name}</span>{" "}
                <span className="text-muted-foreground">· {u.username}</span>
                {u.id === me.id ? <span className="text-muted-foreground"> (tu)</span> : null}
              </p>
              <p className="text-xs text-muted-foreground">
                {u.must_change_password
                  ? "Password provvisoria: non ancora entrato"
                  : u.last_login_at
                    ? `Ultimo accesso ${formatDateTime(new Date(u.last_login_at))}`
                    : "Mai entrato"}
              </p>
            </li>
          ))}
        </ul>
        <div className="border-t border-linea pt-4">
          <h3 className="mb-3 text-sm font-medium">Aggiungi un operatore</h3>
          <AddOperatorForm />
        </div>
      </section>
    </div>
  );
}
