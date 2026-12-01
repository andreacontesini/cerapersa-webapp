import { CircleCheck, TriangleAlert } from "lucide-react";
import type { OnlineStatus } from "@/lib/online-sync";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";

const time = (iso: string) => formatTime(new Date(iso));

/** Riga di stato degli ordini online sotto l'evento attivo. */
export function OnlineOrdersStatus({ status }: { status: OnlineStatus }) {
  const { ordersCheckedAt, ordersError, webhooks } = status;
  const problems: string[] = [];
  if (ordersError)
    problems.push(`Ultimo controllo degli ordini non riuscito: ${ordersError.message}`);
  if (webhooks?.problem)
    problems.push(`${webhooks.problem}: gli ordini arrivano solo col controllo periodico`);
  const ok = problems.length === 0;

  const parts: string[] = [];
  parts.push(
    ordersCheckedAt
      ? `Ordini online controllati alle ${time(ordersCheckedAt)}`
      : "Ordini online: il primo controllo parte con la cassa aperta",
  );
  if (webhooks?.ok) parts.push("webhook attivi");
  if (webhooks?.reactivatedAt) {
    parts.push(`webhook riattivati in automatico alle ${time(webhooks.reactivatedAt)}`);
  }

  return (
    <div
      className={cn(
        "flex items-start gap-2 px-1 text-xs",
        ok ? "text-muted-foreground" : "text-mattone",
      )}
    >
      {ok ? (
        <CircleCheck aria-hidden className="mt-px size-3.5 shrink-0 text-salvia-scura" />
      ) : (
        <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
      )}
      <p>
        {parts.join(" · ")}
        {problems.map((p) => (
          <span key={p} className="block">
            {p}
          </span>
        ))}
      </p>
    </div>
  );
}
