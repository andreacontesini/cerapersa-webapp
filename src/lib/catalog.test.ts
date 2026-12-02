import { describe, expect, it } from "vitest";
import {
  activeState,
  buildCatalog,
  computeHomeStock,
  isAlwaysAvailable,
  toPosProduct,
} from "./catalog";
import { readLegacyEvent, readLegacyEventStock } from "./legacy-event-meta";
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
const stock = (entries: [number, number][]) => new Map(entries);

describe("giacenze", () => {
  it("casa = totale − evento, mai negativa", () => {
    expect(computeHomeStock(5, 2)).toBe(3);
    expect(computeHomeStock(2, 2)).toBe(0);
    expect(computeHomeStock(1, 3)).toBe(0);
    expect(computeHomeStock(-2, 0)).toBe(0);
  });

  it("i pezzi al banco arrivano da D1 (assente = 0 per i prodotti gestiti)", () => {
    expect(toPosProduct(product(), null, stock([[1, 2]]))).toMatchObject({
      stockTotal: 5,
      eventStock: 2,
      homeStock: 3,
      stockMismatch: false,
    });
    expect(toPosProduct(product(), null)).toMatchObject({ eventStock: 0, homeStock: 5 });
  });

  it("segnala pezzi al banco maggiori del totale", () => {
    const p = toPosProduct(product({ stock_quantity: 1 }), null, stock([[1, 3]]));
    expect(p).toMatchObject({ homeStock: 0, stockMismatch: true });
  });
});

describe("prodotti senza gestione scorte (es. Palo Santo 3pz)", () => {
  const unmanaged = product({ id: 964, manage_stock: false, stock_quantity: null });
  it("non contati: sempre vendibili", () => {
    const p = toPosProduct(unmanaged, null);
    expect(p).toMatchObject({
      manageStock: false,
      stockTotal: null,
      eventStock: null,
      homeStock: null,
    });
    expect(isAlwaysAvailable(p)).toBe(true);
  });
  it("contati al carico: hanno pezzi al banco e si bloccano a zero", () => {
    expect(toPosProduct(unmanaged, null, stock([[964, 4]])).eventStock).toBe(4);
    const soldOut = toPosProduct(unmanaged, null, stock([[964, 0]]));
    expect(soldOut.eventStock).toBe(0);
    expect(isAlwaysAvailable(soldOut)).toBe(false);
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
    product({
      id: 964,
      name: "Palo Santo",
      categories: [{ id: 12, name: "Altri prodotti", slug: "altri" }],
    }),
  ];
  it("in produzione: solo pubblicati, semplici, con prezzo, senza prodotto di test", () => {
    const ids = buildCatalog(all, { testProductId: 1228, testMode: false }).map((p) => p.id);
    expect(ids).toEqual([1, 5, 964]);
  });
  it("in modalità test include il prodotto di test (anche se privato)", () => {
    const withPrivate = all.map((p) => (p.id === 1228 ? { ...p, status: "private" as const } : p));
    expect(
      buildCatalog(withPrivate, { testProductId: 1228, testMode: true }).map((p) => p.id),
    ).toContain(1228);
  });
  it('ordina per categoria e nome, con "Altri prodotti" in fondo', () => {
    const names = buildCatalog(
      [all[6], product({ id: 7, name: "Vaniglia" }), product({ id: 8, name: "Ambra" }), all[5]],
      { testProductId: null, testMode: false },
    ).map((p) => p.name);
    expect(names).toEqual(["Ambra", "Vaniglia", "Acqua", "Palo Santo"]);
  });
});

describe("evento attivo", () => {
  it("stato dall'evento letto su D1", () => {
    expect(activeState(null)).toEqual({ status: "none" });
    const ev = { id: "e1", name: "Fiera", date: "2026-12-08" };
    expect(activeState(ev)).toEqual({ status: "active", event: ev });
  });
});

describe("vecchio formato nei metadati (solo per l'importazione)", () => {
  const meta = (key: string, value: unknown): WooMetaData[] => [{ key, value }];
  it("legge evento e pezzi al banco", () => {
    const ev = { id: "e1", name: "Fiera", date: "2026-12-08" };
    expect(readLegacyEvent(meta("_cp_event", ev))).toEqual(ev);
    expect(readLegacyEvent(meta("_cp_event", JSON.stringify(ev)))).toEqual(ev);
    expect(readLegacyEvent(meta("_cp_event", ""))).toBeNull();
    expect(readLegacyEventStock(meta("_cp_event_stock", "3"))).toBe(3);
    expect(readLegacyEventStock(meta("_cp_event_stock", ""))).toBeNull();
    expect(readLegacyEventStock([])).toBeNull();
  });
});

describe("pagina del prodotto sul sito", () => {
  it("si usa solo se è un indirizzo web (icona nell'angolo del pulsante)", () => {
    const url = "https://www.cera-persa.it/prodotto/ambra/";
    expect(toPosProduct(product({ permalink: url }), null).productUrl).toBe(url);
    expect(toPosProduct(product({ permalink: "javascript:alert(1)" }), null).productUrl).toBeNull();
    expect(toPosProduct(product(), null).productUrl).toBeNull();
  });
});
