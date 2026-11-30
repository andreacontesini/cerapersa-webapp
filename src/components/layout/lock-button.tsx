"use client";

import { Lock } from "lucide-react";
import { usePathname } from "next/navigation";
import { lockAction } from "@/app/blocco/actions";
import { Button } from "@/components/ui/button";

/** Blocca la cassa e, dopo lo sblocco, torna alla pagina corrente. */
export function LockButton() {
  const pathname = usePathname();
  return (
    <form action={lockAction}>
      <input type="hidden" name="next" value={pathname} />
      <Button type="submit" variant="ghost" size="xs" className="text-muted-foreground">
        <Lock aria-hidden />
        Blocca
      </Button>
    </form>
  );
}
