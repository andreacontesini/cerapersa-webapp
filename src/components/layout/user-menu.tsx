"use client";

import { CircleUser, Lock, LogOut } from "lucide-react";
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

/** Sul telefono: operatore, Account, Blocca ed Esci in un menu (in alto c'è poco spazio). */
export function UserMenu({ userName }: { userName: string }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const lock = () =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("next", pathname);
      await lockAction(fd);
    });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="h-10 max-w-36 text-muted-foreground"
            aria-label={`Menu di ${userName}`}
            disabled={pending}
          />
        }
      >
        <CircleUser aria-hidden className="size-5" />
        <span className="truncate">{userName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Collegato come {userName}</DropdownMenuLabel>
          <DropdownMenuItem className="h-11" render={<Link href="/account" />}>
            <CircleUser aria-hidden />
            Account
          </DropdownMenuItem>
          <DropdownMenuItem className="h-11" onClick={lock}>
            <Lock aria-hidden />
            Blocca la cassa
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="h-11" onClick={() => startTransition(() => logout())}>
          <LogOut aria-hidden />
          Esci
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
