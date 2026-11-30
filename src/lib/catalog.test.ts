import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  computeHomeStock,
  eventWriteTargets,
  isAlwaysAvailable,
  readActiveEvent,
  readEvent,
  readEventStock,
  toPosProduct,
} from "./catalog";
import type { WooMetaData, WooProduct } from "./woo/types";

const product = (over: Partial<WooProduct> = {}): WooProduct => ({
  id: 1,
  name: "Ambra",
  status: "publish",
  type: "simple",
  price: "24",
  regular_price: "24",
  sale_price: "",
  on_sale: false,
  manage_stock: true,
  stock_quantity: 5,
  stock_status: "instock",
  categories: [{ id: 10, name: "Candele di soia", slug: "candele" }],
  images: [],
  meta_data: [],
  ...over,
});
const meta = (key: string, value: unknown): WooMetaData[] => [{ key, value }];
const ev = { id: "e1", name: "Mercatino di Natale", date: "2026-12-08" };

describe("giacenze", () => {
  it("casa = totale − evento, mai negativa", () => {
    expect(computeHomeStock(5, 2)).toBe(3);
    expect(computeHomeStock(2, 2)).toBe(0);
    expect(computeHomeStock(1, 3)).toBe(0);
    expect(computeHomeStock(-2, 0)).toBe(0);
  });

  it("legge la giacenza evento in modo sicuro", () => {
    expect(readEventStock([])).toBe(0);
    expect(readEventStock(meta("_cp_event_stock", "3"))).toBe(3);
    expect(readEventStock(meta("_cp_event_stock", 4))).toBe(4);
    expect(readEventStock(meta("_cp_event_stock", ""))).toBe(0);
    expect(readEventStock(meta("_cp_event_stock", "-2"))).toBe(0);
    expect(readEventStock(meta("_cp_event_stock", "1.5"))).toBe(0);
    expect(readEventStock(meta("_cp_event_stock", "abc"))).toBe(0);
  });

  it("calcola le tre giacenze del prodotto", () => {
    const p = toPosProduct(
      product({ stock_quantity: 5, meta_data: meta("_cp_event_stock", "2") }),
      null,
    );
    expect(p).toMatchObject({ stockTotal: 5, eventStock: 2, homeStock: 3, stockMismatch: false });
  });

  it("segnala giacenza evento maggiore del totale", () => {
    const p = toPosProduct(
      product({ stock_quantity: 1, meta_data: meta("_cp_event_stock", "3") }),
      null,
    );
    expect(p).toMatchObject({ homeStock: 0, stockMismatch: true });
  });

  it("prodotti senza gestione scorte: sempre vendibili, senza giacenze", () => {
    const p = toPosProduct(product({ manage_stock: false, stock_quantity: null }), null);
    expect(p).toMatchObject({
      manageStock: false,
      stockTotal: null,
      eventStock: null,
      homeStock: null,
    });
  });
});

describe("prezzi e nomi", () => {
  it("usa i centesimi e riconosce i saldi", () => {
    const p = toPosProduct(product({ price: "18", regular_price: "32", on_sale: true }), null);
    expect(p).toMatchObject({ priceCents: 1800, regularPriceCents: 3200, onSale: true });
  });
  it("decodifica i nomi", () => {
    expect(toPosProduct(product({ name: "Bergamot &amp; Pepper" }), null).name).toBe(
      "Bergamot & Pepper",
    );
  });
});

describe("filtro dei prodotti in cassa", () => {
  const all = [
    product({ id: 1, name: "Ambra" }),
    product({ id: 2, name: "Bozza", status: "draft" }),
    product({ id: 3, name: "Variabile", type: "variable" }),
    product({ id: 4, name: "Senza prezzo", price: "" }),
    product({ id: 1228, name: "Test", status: "publish" }),
    product({ id: 5, name: "Acqua", categories: [{ id: 11, name: "Home Spray", slug: "spray" }] }),
  ];

  it("in produzione: solo pubblicati, semplici, con prezzo, senza prodotto di test", () => {
    const ids = buildCatalog(all, { testProductId: 1228, testMode: false }).map((p) => p.id);
    expect(ids).toEqual([1, 5]);
  });

  it("in modalità test include il prodotto di test (anche se privato)", () => {
    const withPrivate = all.map((p) => (p.id === 1228 ? { ...p, status: "private" as const } : p));
    const ids = buildCatalog(withPrivate, { testProductId: 1228, testMode: true }).map((p) => p.id);
    expect(ids).toContain(1228);
  });

  it("ordina per categoria e poi per nome", () => {
    const names = buildCatalog(
      [product({ id: 1, name: "Vaniglia" }), product({ id: 2, name: "Ambra" }), all[5]],
      { testProductId: null, testMode: false },
    ).map((p) => p.name);
    expect(names).toEqual(["Ambra", "Vaniglia", "Acqua"]);
  });
});

describe("evento attivo", () => {
  it("legge l'evento come oggetto o stringa JSON", () => {
    expect(readEvent(meta("_cp_event", ev))).toEqual(ev);
    expect(readEvent(meta("_cp_event", JSON.stringify(ev)))).toEqual(ev);
  });
  it("evento assente, vuoto o malformato → nessun evento", () => {
    expect(readEvent([])).toBeNull();
    expect(readEvent(meta("_cp_event", ""))).toBeNull();
    expect(readEvent(meta("_cp_event", { id: "x" }))).toBeNull();
    expect(readEvent(meta("_cp_event", "{rotto"))).toBeNull();
  });
  it("ricava lo stato dell'evento dai prodotti", () => {
    expect(readActiveEvent([product()])).toEqual({ status: "none" });
    expect(
      readActiveEvent([product({ meta_data: meta("_cp_event", ev) }), product({ id: 2 })]),
    ).toEqual({ status: "active", event: ev });
    const other = { ...ev, id: "e2" };
    expect(
      readActiveEvent([
        product({ meta_data: meta("_cp_event", ev) }),
        product({ id: 2, meta_data: meta("_cp_event", other) }),
      ]).status,
    ).toBe("conflict");
  });
});

describe("prodotti su cui scrivere l'evento", () => {
  const pos = [product({ id: 1 }), product({ id: 1228 }), product({ id: 5 })];
  it("in produzione: tutti i prodotti della cassa", () => {
    expect(eventWriteTargets(pos, [])).toEqual([1, 1228, 5]);
  });
  it("in modalità test: solo quelli permessi", () => {
    expect(eventWriteTargets(pos, [1228])).toEqual([1228]);
  });
});

describe("prodotti senza gestione scorte (es. Palo Santo 3pz)", () => {
  const unmanaged = (meta_data: WooMetaData[] = []) =>
    toPosProduct(product({ manage_stock: false, stock_quantity: null, meta_data }), null);

  it("non contati: sempre vendibili", () => {
    const p = unmanaged();
    expect(p.eventStock).toBeNull();
    expect(isAlwaysAvailable(p)).toBe(true);
    expect(isAlwaysAvailable(unmanaged(meta("_cp_event_stock", "")))).toBe(true);
  });

  it("contati al carico: hanno pezzi al banco e si bloccano a zero", () => {
    const counted = unmanaged(meta("_cp_event_stock", "4"));
    expect(counted).toMatchObject({ eventStock: 4, stockTotal: null, stockMismatch: false });
    expect(isAlwaysAvailable(counted)).toBe(false);
    const soldOut = unmanaged(meta("_cp_event_stock", "0"));
    expect(soldOut.eventStock).toBe(0);
    expect(isAlwaysAvailable(soldOut)).toBe(false);
  });
});
