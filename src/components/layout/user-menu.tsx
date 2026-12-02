"use client";

import { CircleUser, Lock, LogOut, ScrollText } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { lockAction } from "@/app/blocco/actions";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Menu dell'operatore (il suo nome in alto a destra): Account e Registro, che non servono
 * durante il lavoro e quindi non stanno nel menu principale. Sul telefono, dove in alto c'è
 * poco spazio, contiene anche Blocca ed Esci.
 * Pallino rosso: errori nel registro nelle ultime 24 ore.
 */
export function UserMenu({
  userName,
  recentErrors,
  variant,
}: {
  userName: string;
  recentErrors: number;
  variant: "desktop" | "mobile";
}) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const mobile = variant === "mobile";
  const lock = () =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("next", pathname);
      await lockAction(fd);
    });
  const errorDot =
    recentErrors > 0 ? (
      <span
        aria-hidden
        className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-mattone ring-2 ring-crema"
      />
    ) : null;
  const itemClass = mobile ? "h-11" : "h-9";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size={mobile ? "sm" : "xs"}
            className={cn("text-muted-foreground", mobile ? "h-10 max-w-36" : "max-w-48")}
            aria-label={`Menu di ${userName}${recentErrors > 0 ? ": errori recenti nel registro" : ""}`}
            disabled={pending}
          />
        }
      >
        <span className="relative">
          <CircleUser aria-hidden className={mobile ? "size-5" : "size-3.5"} />
          {errorDot}
        </span>
        <span className="truncate">{userName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Collegato come {userName}</DropdownMenuLabel>
          <DropdownMenuItem className={itemClass} render={<Link href="/account" />}>
            <CircleUser aria-hidden />
            Account
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} render={<Link href="/registro" />}>
            <ScrollText aria-hidden />
            Registro
            {recentErrors > 0 ? (
              <span className="ml-auto rounded-full bg-mattone px-1.5 text-xs font-medium text-white tabular-nums">
                {recentErrors}
              </span>
            ) : null}
          </DropdownMenuItem>
          {mobile ? (
            <DropdownMenuItem className={itemClass} onClick={lock}>
              <Lock aria-hidden />
              Blocca la cassa
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
        {mobile ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className={itemClass} onClick={() => startTransition(() => logout())}>
              <LogOut aria-hidden />
              Esci
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
