"use client";

import { useActionState } from "react";
import type { AccountFormState } from "@/app/benvenuto/actions";
import { AuthField } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import { chooseOwnPassword } from "./actions";

export function OwnPasswordForm({ username }: { username: string }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(
    chooseOwnPassword,
    {},
  );
  const f = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4">
      <AuthField
        id="username"
        name="username"
        label="Nome utente"
        defaultValue={state.values?.username ?? username}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        error={f.username}
      />
      <AuthField
        id="password"
        name="password"
        type="password"
        label="Nuova password"
        hint="Almeno 8 caratteri."
        autoComplete="new-password"
        autoFocus
        required
        error={f.password}
      />
      <AuthField
        id="confirm"
        name="confirm"
        type="password"
        label="Ripeti la password"
        autoComplete="new-password"
        required
        error={f.confirm}
      />
      <Button type="submit" size="xl" disabled={pending} className="mt-1 w-full">
        {pending ? "Salvataggio…" : "Salva ed entra"}
      </Button>
    </form>
  );
}
