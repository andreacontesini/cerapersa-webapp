"use client";

import { ChevronUp, Handshake, PackageOpen, TriangleAlert, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useCanSell } from "@/components/layout/connection-status";
import { cartTotals, reconcileCart, remainingToAdd } from "@/lib/cart";
import { formatEuro } from "@/lib/money";
import { GoalBar } from "./goal-bar";
import { cn } from "@/lib/utils";
import { directSaleView, type CpEvent, type PosProduct } from "@/lib/catalog";
import { DIRECT_EVENT_ID } from "@/lib/direct-sales";
import { useCart } from "@/stores/cart";
import { useConnection } from "@/stores/connection";
import type { AlertRow } from "@/lib/alerts-repo";
import { AlertsBanner } from "./alerts-banner";
import { CartPanel } from "./cart-panel";
import { CustomProduct } from "./custom-product";
import { ProductGrid } from "./product-grid";

/** Ogni quanto rileggere giacenze ed evento da WooCommerce. */
const REFRESH_MS = 30_000;

export function PosScreen({
  event,
  initialProducts,
  initialAlerts,
  loadDone = true,
  initialGoal = { income: 0, spent: 0 },
  initialReserved = {},
}: {
  /** null = nessun mercatino attivo: la cassa fa vendite dirette */
  event: CpEvent | null;
  initialProducts: PosProduct[];
  initialAlerts: AlertRow[];
  /** Carico dei pezzi al banco già fatto per l'evento */
  loadDone?: boolean;
  /** Incassato e spese dell'evento: obiettivo "spese coperte" */
  initialGoal?: { income: number; spent: number };
  /** Vendita diretta: pezzi prenotati per prodotto */
  initialReserved?: Record<number, number>;
}) {
  const direct = event === null;
  const eventId = event?.id ?? null;
  const cartKey = event?.id ?? DIRECT_EVENT_ID;
  const view = useCallback(
    (list: PosProduct[]) => (direct ? directSaleView(list) : list),
    [direct],
  );
  const [baseProducts, setProducts] = useState(() => view(initialProducts));
  const [reserved, setReserved] = useState(initialReserved);
  // Prenotazione in modifica o da ritirare: i suoi pezzi sono già fuori dalla giacenza, quindi
  // per questo carrello contano come disponibili
  const reservation = useCart((s) => (direct ? s.reservation : null));
  const products = useMemo(() => {
    const extra = reservation?.originalQty;
    if (!extra) return baseProducts;
    return baseProducts.map((p) =>
      extra[p.id] && p.eventStock !== null ? { ...p, eventStock: p.eventStock + extra[p.id] } : p,
    );
  }, [baseProducts, reservation]);
  const [alerts, setAlerts] = useState(initialAlerts);
  const [onlineWarning, setOnlineWarning] = useState<string | null>(null);
  const [goal, setGoal] = useState(initialGoal);
  /** Sul telefono il carrello si apre a tutto schermo */
  const [cartOpen, setCartOpen] = useState(false);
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
      useCart.getState().bindEvent(cartKey);
      setHydrated(true);
    });
  }, [cartKey]);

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
        goal?: { income: number; spent: number } | null;
        reserved?: Record<number, number>;
        event: { status: string; event?: CpEvent };
      };
      setSync(true);
      const activeId = data.event.status === "active" ? (data.event.event?.id ?? null) : null;
      if (activeId !== eventId) {
        // Evento cambiato, chiuso o aperto (fine della vendita diretta): la pagina si aggiorna
        router.refresh();
        return;
      }
      setProducts(view(data.products));
      setAlerts(data.alerts ?? []);
      setOnlineWarning(data.onlineWarning ?? null);
      if (data.goal) setGoal(data.goal);
      setReserved(data.reserved ?? {});
    } catch {
      setSync(false);
    } finally {
      refreshing.current = false;
    }
  }, [eventId, setSync, router, view]);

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
    // Prodotti personalizzati (id negativo, solo vendita diretta): senza giacenza, restano
    const custom = direct ? current.filter((l) => l.productId < 0) : [];
    const map = custom.length
      ? new Map([...stockMap, ...custom.map((l) => [l.productId, null] as const)])
      : stockMap;
    const { lines: next, changed } = reconcileCart(current, map);
    if (changed.length > 0) {
      replaceLines(next);
      toast.warning(
        `Carrello aggiornato: pezzi ${direct ? "disponibili" : "al banco"} cambiati per ${changed.join(", ")}.`,
      );
    }
  }, [stockMap, hydrated, direct]);

  const inCart = useMemo(() => Object.fromEntries(lines.map((l) => [l.productId, l.qty])), [lines]);

  const addProduct = (p: PosProduct) => {
    if (reservation?.mode === "pickup") {
      toast.info("Durante il ritiro i pezzi non si cambiano.", {
        description: "Per aggiungerne o toglierne esci e usa Modifica in Prenotazioni.",
      });
      return;
    }
    if (remainingToAdd(p.eventStock, inCart[p.id] ?? 0) === 0) return;
    add({ id: p.id, name: p.name, priceCents: p.priceCents });
  };

  const totals = cartTotals(hydrated ? lines : []);

  return (
    <div className="-mx-4 -my-6 grid h-[calc(100dvh-var(--header-h)-var(--mobile-nav-h)-var(--footer-h))] grid-cols-1 sm:-mx-6 md:grid-cols-[1fr_22rem]">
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
          {direct ? (
            // Ben visibile: senza mercatino si vende fuori evento, non deve sfuggire
            <div
              role="status"
              className="flex items-start gap-3 rounded-lg border border-ambra/25 bg-ambra-chiara px-4 py-3"
            >
              <Handshake aria-hidden className="mt-0.5 size-5 shrink-0 text-ambra" />
              <div className="flex flex-col gap-0.5">
                <p className="text-md font-semibold text-ambra">Vendita diretta</p>
                <p className="text-sm">
                  Nessun mercatino attivo: le vendite scalano la giacenza del magazzino e si pagano
                  in contanti, con SumUp o con PayPal.
                </p>
              </div>
            </div>
          ) : null}
          {!direct && !loadDone ? (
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
          {!direct && onlineWarning ? (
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
          {direct ? null : (
            <>
              <GoalBar income={goal.income} spent={goal.spent} />
              <AlertsBanner alerts={alerts} onHandled={() => void refresh()} />
            </>
          )}
          {direct && hydrated ? <CustomProduct /> : null}
          <ProductGrid
            products={products}
            inCart={hydrated ? inCart : {}}
            onAdd={addProduct}
            direct={direct}
            reserved={direct ? reserved : undefined}
          />
        </div>
        {/* Telefono: riepilogo del carrello sempre a portata di pollice */}
        {totals.pieces > 0 ? (
          <div className="sticky bottom-0 z-10 mt-auto bg-gradient-to-t from-crema via-crema/95 to-transparent px-4 pt-4 pb-3 md:hidden">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex h-14 w-full items-center gap-3 rounded-lg bg-antracite px-4 text-crema shadow-[0_6px_20px_rgb(59_55_56/0.25)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.99]"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-crema/15 text-sm font-semibold tabular-nums">
                {totals.pieces}
              </span>
              <span className="font-medium">Carrello</span>
              <span className="ml-auto text-lg font-semibold tabular-nums">
                {formatEuro(totals.total)}
              </span>
              <ChevronUp aria-hidden className="size-5" />
            </button>
          </div>
        ) : null}
      </div>
      {hydrated ? (
        <CartPanel
          eventId={cartKey}
          direct={direct}
          stockOf={(id) => stockMap.get(id) ?? null}
          canSell={canSell}
          onSold={() => void refresh()}
          onClose={() => setCartOpen(false)}
          className={cn(
            "max-md:fixed max-md:inset-0 max-md:z-40 max-md:border-l-0 max-md:pt-[env(safe-area-inset-top)] max-md:pb-[env(safe-area-inset-bottom)]",
            !cartOpen && "max-md:hidden",
          )}
        />
      ) : (
        <aside className="hidden border-l border-linea bg-card md:block" aria-busy />
      )}
    </div>
  );
}
