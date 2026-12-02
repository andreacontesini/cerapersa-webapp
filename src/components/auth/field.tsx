"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Campo dei moduli di accesso: etichetta, testo a 17 px (sul telefono iOS non ingrandisce la
 * pagina sotto i 16 px), errore sotto il campo. Per le password c'è "mostra / nascondi".
 */
export function AuthField({
  id,
  label,
  hint,
  error,
  reserveMessage = false,
  compact = false,
  type = "text",
  ...props
}: {
  /** Misura dei moduli dell'app (Account); senza, quella grande delle pagine di accesso */
  compact?: boolean;
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** Riga sempre riservata sotto il campo: l'errore compare senza spostare il pulsante */
  reserveMessage?: boolean;
} & Omit<React.ComponentProps<"input">, "id">) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && visible ? "text" : type}
          className={cn(!compact && "h-11 text-lg", isPassword && "pr-11")}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...props}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Nascondi la password" : "Mostra la password"}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            {visible ? (
              <EyeOff aria-hidden className="size-4" />
            ) : (
              <Eye aria-hidden className="size-4" />
            )}
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-mattone">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : reserveMessage ? (
        <p aria-hidden className="h-5" />
      ) : null}
    </div>
  );
}
