"use client";

import { useActionState } from "react";
import { AuthField } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import { createFirstAccount, type AccountFormState } from "./actions";

export function FirstAccountForm() {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(
    createFirstAccount,
    {},
  );
  const f = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4">
      <AuthField
        id="displayName"
        name="displayName"
        label="Il tuo nome"
        hint="Come compari in cassa e nelle vendite, es. Andrea."
        defaultValue={state.values?.displayName}
        autoComplete="given-name"
        autoFocus
        required
        error={f.displayName}
      />
      <AuthField
        id="username"
        name="username"
        label="Nome utente"
        hint="Per entrare: da 3 a 30 caratteri, lettere, numeri, punto o trattino."
        defaultValue={state.values?.username}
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
        label="Password"
        hint="Almeno 8 caratteri."
        autoComplete="new-password"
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
      {state.error ? (
        <p role="alert" className="text-sm text-mattone">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" size="xl" disabled={pending} className="mt-1 w-full">
        {pending ? "Creazione…" : "Crea l'account ed entra"}
      </Button>
    </form>
  );
}
