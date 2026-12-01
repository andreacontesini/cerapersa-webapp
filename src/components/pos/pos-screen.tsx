"use client";

import { PackageOpen, TriangleAlert, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useCanSell } from "@/components/layout/connection-status";
import { reconcileCart, remainingToAdd } from "@/lib/cart";
import type { CpEvent, PosProduct } from "@/lib/catalog";
import { useCart } from "@/stores/cart";
import { useConnection } from "@/stores/connection";
import type { AlertRow } from "@/lib/alerts-repo";
import { AlertsBanner } from "./alerts-banner";
import { CartPanel } from "./cart-panel";
import { ProductGrid } from "./product-grid";

/** Ogni quanto rileggere giacenze ed evento da WooCommerce. */
const REFRESH_MS = 30_000;

export function PosScreen({
  event,
  initialProducts,
  initialAlerts,
  loadDone = true,
}: {
  event: CpEvent;
  initialProducts: PosProduct[];
  initialAlerts: AlertRow[];
  /** Carico dei pezzi al banco già fatto per l'evento */
  loadDone?: boolean;
}) {
  const [products, setProducts] = useState(initialProducts);
  const [alerts, setAlerts] = useState(initialAlerts);
  const [onlineWarning, setOnlineWarning] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const { online, canSell } = useCanSell();
  const setSync = useConnection((s) => s.setSync);
  const lines = useCart((s) => s.lines);
  const add = useCart((s) => s.add);
  const refreshing = useRef(false);
  const router = useRouter();

  // Carrello salvato nel browser: ripristinato dopo il montaggio, legato all'evento attivo
  useEffect(() => {
    void Promise.resolve(useCart.persist.rehydrate()).then(() => {
      useCart.getState().bindEvent(event.id);
      setHydrated(true);
    });
  }, [event.id]);

  const stockMap = useMemo(
    () => new Map(products.map((p) => [p.id, p.eventStock] as const)),
    [products],
  );

  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (res.status === 423) {
        // Cassa bloccata (anche da un'altra scheda)
        router.push("/blocco");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as {
        products: PosProduct[];
        alerts: AlertRow[];
        onlineWarning?: string | null;
        event: { status: string; event?: CpEvent };
      };
      setSync(true);
      if (data.event.status !== "active" || data.event.event?.id !== event.id) {
        // L'evento è cambiato o è stato chiuso: la pagina si aggiorna dal server
        router.refresh();
        return;
      }
      setProducts(data.products);
      setAlerts(data.alerts ?? []);
      setOnlineWarning(data.onlineWarning ?? null);
    } catch {
      setSync(false);
    } finally {
      refreshing.current = false;
    }
  }, [event.id, setSync, router]);

  // Aggiornamento periodico, al ritorno sulla finestra e al ritorno della rete
  useEffect(() => {
    const id = window.setInterval(refresh, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);

  // Se le giacenze scendono (es. ordine online), il carrello si adegua
  useEffect(() => {
    if (!hydrated) return;
    const { lines: current, replaceLines } = useCart.getState();
    const { lines: next, changed } = reconcileCart(current, stockMap);
    if (changed.length > 0) {
      replaceLines(next);
      toast.warning(`Carrello aggiornato: pezzi al banco cambiati per ${changed.join(", ")}.`);
    }
  }, [stockMap, hydrated]);

  const inCart = useMemo(() => Object.fromEntries(lines.map((l) => [l.productId, l.qty])), [lines]);

  const addProduct = (p: PosProduct) => {
    if (remainingToAdd(p.eventStock, inCart[p.id] ?? 0) === 0) return;
    add({ id: p.id, name: p.name, priceCents: p.priceCents });
  };

  return (
    <div className="-mx-4 -my-6 grid h-[calc(100dvh-3rem)] grid-cols-[1fr_22rem] sm:-mx-6">
      <div className="flex min-h-0 flex-col overflow-y-auto">
        {!canSell ? (
          <div
            role="alert"
            className="sticky top-0 z-10 flex items-start gap-3 bg-mattone px-6 py-3 text-white"
          >
            <WifiOff aria-hidden className="mt-0.5 size-5 shrink-0" />
            <p>
              <span className="font-semibold">
                {!online ? "Senza rete." : "WooCommerce non risponde."}
              </span>{" "}
              Le vendite sono bloccate finché la connessione non torna. Prova l&apos;hotspot del
              telefono.
            </p>
          </div>
        ) : null}
        <div className="flex flex-col gap-4 px-4 py-5 sm:px-6">
          {!loadDone ? (
            <div
              role="status"
              className="flex flex-wrap items-center gap-3 rounded-md border border-ambra/30 bg-ambra-chiara px-3 py-2 text-sm"
            >
              <PackageOpen aria-hidden className="size-4 shrink-0 text-ambra" />
              <p className="min-w-0 flex-1">
                <span className="font-semibold">Carico non ancora fatto.</span>{" "}
                <span className="text-muted-foreground">
                  Indica quanti pezzi hai portato al banco per poterli vendere.
                </span>
              </p>
              <Link href="/carico" className="text-sm font-medium underline">
                Vai al carico
              </Link>
            </div>
          ) : null}
          {onlineWarning ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-md border border-mattone/30 bg-mattone-chiaro px-3 py-2 text-sm"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-mattone" />
              <p>
                <span className="font-semibold">{onlineWarning.replace(/\.$/, "")}.</span>{" "}
                <span className="text-muted-foreground">
                  Gli ordini fatti sul sito in questi minuti potrebbero non togliere i pezzi dal
                  banco: controlla gli ordini nuovi su WooCommerce.
                </span>
              </p>
            </div>
          ) : null}
          <AlertsBanner alerts={alerts} onHandled={() => void refresh()} />
          <ProductGrid products={products} inCart={hydrated ? inCart : {}} onAdd={addProduct} />
        </div>
      </div>
      {hydrated ? (
        <CartPanel
          eventId={event.id}
          stockOf={(id) => stockMap.get(id) ?? null}
          canSell={canSell}
          onSold={() => void refresh()}
        />
      ) : (
        <aside className="border-l border-linea bg-card" aria-busy />
      )}
    </div>
  );
}
