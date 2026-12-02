"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { AuthField } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import { addOperator, updateMyAccount, type AccountActionState } from "./actions";

function useToastResult(state: AccountActionState) {
  useEffect(() => {
    if (state.ok) toast.success(state.ok);
    if (state.error) toast.error(state.error);
  }, [state]);
}

export function MyAccountForm({
  displayName,
  username,
}: {
  displayName: string;
  username: string;
}) {
  const [state, action, pending] = useActionState<AccountActionState, FormData>(
    updateMyAccount,
    {},
  );
  useToastResult(state);
  const f = state.fieldErrors ?? {};
  return (
    // Dopo un salvataggio riuscito il modulo si ricrea: password svuotate, valori aggiornati
    <form action={action} key={state.ok ?? "form"} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <AuthField
          compact
          id="me-displayName"
          name="displayName"
          label="Nome visualizzato"
          defaultValue={state.values?.displayName ?? displayName}
          required
          error={f.displayName}
        />
        <AuthField
          compact
          id="me-username"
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
          compact
          id="me-password"
          name="password"
          type="password"
          label="Nuova password"
          hint="Lascia vuoto per non cambiarla."
          autoComplete="new-password"
          error={f.password}
        />
        <AuthField
          compact
          id="me-confirm"
          name="confirm"
          type="password"
          label="Ripeti la nuova password"
          autoComplete="new-password"
          error={f.confirm}
        />
      </div>
      <div className="flex flex-col gap-4 border-t border-linea pt-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <AuthField
            compact
            id="me-current"
            name="current"
            type="password"
            label="Password attuale"
            hint="Serve per confermare qualsiasi modifica."
            autoComplete="current-password"
            required
            error={f.current}
          />
        </div>
        <Button type="submit" size="lg" disabled={pending} className="sm:mb-6">
          {pending ? "Salvataggio…" : "Salva le modifiche"}
        </Button>
      </div>
    </form>
  );
}

export function AddOperatorForm() {
  const [state, action, pending] = useActionState<AccountActionState, FormData>(addOperator, {});
  useToastResult(state);
  const f = state.fieldErrors ?? {};
  return (
    <form action={action} key={state.ok ?? "form"} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <AuthField
          compact
          id="op-displayName"
          name="displayName"
          label="Nome"
          placeholder="Gilda"
          defaultValue={state.values?.displayName}
          autoComplete="off"
          required
          error={f.displayName}
        />
        <AuthField
          compact
          id="op-username"
          name="username"
          label="Nome utente"
          placeholder="gilda"
          defaultValue={state.values?.username}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          error={f.username}
        />
        <AuthField
          compact
          id="op-password"
          name="password"
          type="password"
          label="Password provvisoria"
          hint="Almeno 8 caratteri."
          autoComplete="new-password"
          required
          error={f.password}
        />
      </div>
      <div>
        <Button
          type="submit"
          variant="outline"
          size="lg"
          className="max-sm:w-full"
          disabled={pending}
        >
          {pending ? "Creazione…" : "Crea l'account"}
        </Button>
      </div>
    </form>
  );
}
