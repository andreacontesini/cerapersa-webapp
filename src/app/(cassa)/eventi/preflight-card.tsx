"use client";

import { CircleCheck, CircleX, RotateCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { withProgress } from "@/components/progress-toast";
import { Button } from "@/components/ui/button";
import type { CheckStatus, PreflightResult } from "@/lib/preflight";
import { EXPECTED_MS } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { rerunPreflightAction } from "./actions";

interface Row {
  key: string;
  label: string;
  status: CheckStatus;
  detail: string;
  fix?: string;
  link?: { href: string; text: string };
}

const ICON = {
  ok: <CircleCheck aria-label="ok" className="size-4 shrink-0 text-salvia-scura" />,
  warn: <TriangleAlert aria-label="avviso" className="size-4 shrink-0 text-ambra" />,
  error: <CircleX aria-label="errore" className="size-4 shrink-0 text-mattone" />,
} as const;

/** Prova generale dell'evento attivo: una riga per controllo, più il promemoria del carico. */
export function PreflightCard({
  eventId,
  result,
  ranAtText,
  loadDone,
  loadedPieces,
}: {
  eventId: string;
  result: PreflightResult | null;
  /** "alle 10:42 di oggi" (calcolato sul server, fuso di Roma) */
  ranAtText: string | null;
  loadDone: boolean;
  loadedPieces: number;
}) {
  const [pending, startTransition] = useTransition();

  const rerun = () =>
    startTransition(async () => {
      const res = await withProgress("Prova generale", EXPECTED_MS.preflight, () =>
        rerunPreflightAction(eventId),
      );
      if (res.error) toast.error(res.error);
      else toast.success("Prova generale aggiornata");
    });

  const rows: Row[] = (result?.checks ?? []).map((c) => ({ key: c.id, ...c }));
  rows.push(
    loadDone
      ? {
          key: "load",
          label: "Carico",
          status: "ok",
          detail: `Fatto: ora ${loadedPieces} ${loadedPieces === 1 ? "pezzo" : "pezzi"} al banco`,
        }
      : {
          key: "load",
          label: "Carico",
          status: "warn",
          detail: "Non ancora fatto",
          fix: "Indica quanti pezzi porti al banco, altrimenti in cassa non si vende niente.",
          link: { href: "/carico", text: "Vai al carico" },
        },
  );
  const issues = rows.filter((r) => r.status !== "ok").length;
  const hasError = rows.some((r) => r.status === "error");

  return (
    <section
      aria-label="Prova generale"
      className="flex flex-col gap-3 rounded-lg border border-linea bg-card p-4 md:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-semibold">Prova generale</h2>
          <p className="text-xs text-muted-foreground">
            {result && ranAtText
              ? `Eseguita ${ranAtText}`
              : "Non ancora eseguita per questo evento"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {result ? (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                issues === 0
                  ? "bg-salvia-chiara text-salvia-scura"
                  : hasError
                    ? "bg-mattone-chiaro text-mattone"
                    : "bg-ambra-chiara text-ambra",
              )}
            >
              {issues === 0
                ? "Tutto pronto"
                : `${issues} ${issues === 1 ? "cosa" : "cose"} da sistemare`}
            </span>
          ) : null}
          <Button variant="outline" size="sm" disabled={pending} onClick={rerun}>
            <RotateCw aria-hidden className={cn("size-3.5", pending && "animate-spin")} />
            {result ? "Ripeti la prova" : "Esegui la prova"}
          </Button>
        </div>
      </div>

      <ul className="flex flex-col divide-y divide-linea">
        {rows.map((r) => (
          <li key={r.key} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
            <span className="mt-0.5">{ICON[r.status]}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-sm">
                <span className="font-medium">{r.label}</span>{" "}
                <span className="text-muted-foreground">· {r.detail}</span>
              </p>
              {r.status !== "ok" && (r.fix || r.link) ? (
                <p className="text-xs text-muted-foreground">
                  {r.fix}{" "}
                  {r.link ? (
                    <Link href={r.link.href} className="font-medium text-foreground underline">
                      {r.link.text}
                    </Link>
                  ) : null}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
