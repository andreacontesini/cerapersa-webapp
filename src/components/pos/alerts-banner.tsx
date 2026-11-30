"use client";

import { PackageCheck, Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { handleAlert } from "@/app/(cassa)/actions";
import { Button } from "@/components/ui/button";
import type { AlertRow } from "@/lib/alerts-repo";
import { cn } from "@/lib/utils";
import { withProgress } from "@/components/progress-toast";
import { EXPECTED_MS } from "@/lib/progress";

/** Avvisi degli ordini online: pezzi da mettere da parte o da rimettere al banco. */
export function AlertsBanner({ alerts, onHandled }: { alerts: AlertRow[]; onHandled: () => void }) {
  const [hidden, setHidden] = useState<number[]>([]);
  const [pending, startTransition] = useTransition();
  const visible = alerts.filter((a) => !hidden.includes(a.id));
  if (visible.length === 0) return null;

  const done = (a: AlertRow) =>
    startTransition(async () => {
      setHidden((h) => [...h, a.id]);
      const res = await withProgress("Aggiornamento avviso", EXPECTED_MS.alert, () =>
        handleAlert(a.id),
      );
      if (!res.ok) {
        setHidden((h) => h.filter((id) => id !== a.id));
        toast.error(res.error ?? "Avviso non aggiornato");
        return;
      }
      onHandled();
    });

  return (
    <section aria-label="Ordini online" className="flex flex-col gap-1.5">
      {visible.map((a) => {
        const setAside = a.kind === "set_aside";
        return (
          <div
            key={a.id}
            role="alert"
            className={cn(
              "flex flex-wrap items-center gap-3 rounded-md border px-3 py-2",
              setAside ? "border-ambra/30 bg-ambra-chiara" : "border-salvia/60 bg-salvia-chiara",
            )}
          >
            {setAside ? (
              <PackageCheck aria-hidden className="size-4 shrink-0 text-ambra" />
            ) : (
              <Undo2 aria-hidden className="size-4 shrink-0 text-salvia-scura" />
            )}
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">
                {setAside ? "Metti da parte" : "Rimetti al banco"} {a.qty} × {a.product_name}
              </span>{" "}
              <span className="text-muted-foreground">
                {setAside
                  ? `per l'ordine online n. ${a.order_number}${a.customer_name ? ` di ${a.customer_name}` : ""}: a casa non ce n'erano.`
                  : `l'ordine online n. ${a.order_number} è stato annullato.`}
              </span>
            </p>
            <Button size="xs" variant="outline" disabled={pending} onClick={() => done(a)}>
              {setAside ? "Messo da parte" : "Rimesso al banco"}
            </Button>
          </div>
        );
      })}
    </section>
  );
}
