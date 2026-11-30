import Link from "next/link";
import { getActiveEventState } from "@/lib/events";
import { formatEventDate } from "@/lib/time";

/** Evento attivo nell'intestazione: caricato in streaming, non rallenta la pagina. */
export async function ActiveEventLabel() {
  let state;
  try {
    state = await getActiveEventState();
  } catch {
    return <span className="text-sm text-mattone">Evento non disponibile</span>;
  }
  if (state.status === "active") {
    return (
      <Link
        href="/eventi"
        className="min-w-0 truncate text-sm text-muted-foreground hover:text-foreground"
        title={formatEventDate(state.event.date)}
      >
        Evento: <span className="font-medium text-foreground">{state.event.name}</span>
      </Link>
    );
  }
  if (state.status === "conflict") {
    return (
      <Link
        href="/eventi"
        className="text-sm font-medium text-ambra underline-offset-4 hover:underline"
      >
        Evento da riparare
      </Link>
    );
  }
  return (
    <Link
      href="/eventi"
      className="text-sm text-muted-foreground underline-offset-4 hover:underline"
    >
      Nessun evento attivo
    </Link>
  );
}
