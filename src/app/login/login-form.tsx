"use client";

import { useActionState } from "react";
import { AuthField } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import { firstRunLogin, login, type LoginState } from "./actions";

/** Accesso con nome utente e password. */
export function LoginForm({ next, lastUser }: { next?: string; lastUser?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const username = state.username ?? lastUser ?? "";
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <AuthField
        id="username"
        name="username"
        label="Nome utente"
        defaultValue={username}
        key={username}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={!username}
        required
      />
      <AuthField
        id="password"
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        autoFocus={Boolean(username)}
        required
        reserveMessage
        error={state.error}
      />
      <Button type="submit" size="xl" disabled={pending} className="mt-1 w-full">
        {pending ? "Accesso in corso…" : "Entra"}
      </Button>
    </form>
  );
}

/** Primo avvio: password comune, poi creazione del proprio account. */
export function FirstRunForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(firstRunLogin, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <AuthField
        id="shared-password"
        name="password"
        type="password"
        label="Password della cassa"
        hint="Quella usata finora. Serve una sola volta, per creare il tuo account."
        autoComplete="current-password"
        autoFocus
        required
        error={state.error}
      />
      <Button type="submit" size="xl" disabled={pending} className="mt-1 w-full">
        {pending ? "Verifica…" : "Continua"}
      </Button>
    </form>
  );
}
