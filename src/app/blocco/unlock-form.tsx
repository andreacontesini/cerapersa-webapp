"use client";

import { useActionState } from "react";
import { AuthField } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import { unlockAction, type UnlockState } from "./actions";

export function UnlockForm({ next, username }: { next?: string; username: string }) {
  const [state, action, pending] = useActionState<UnlockState, FormData>(unlockAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      {/* Per i gestori di password: a quale account appartiene la password */}
      <input type="hidden" name="username" value={username} autoComplete="username" />
      <AuthField
        id="unlock-password"
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        autoFocus
        required
        reserveMessage
        error={state.error}
      />
      <Button type="submit" size="xl" disabled={pending} className="mt-1 w-full">
        {pending ? "Sblocco…" : "Sblocca"}
      </Button>
    </form>
  );
}
