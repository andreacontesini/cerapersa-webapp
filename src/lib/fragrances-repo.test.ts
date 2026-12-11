import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  deleteFragrance,
  listFragrances,
  saveFragrance,
  setFragranceStock,
} from "./fragrances-repo";

// Valori di esempio, non dati veri
const input = {
  name: "Lavanda",
  originalName: "Lavender",
  supplier: "Fornitore A",
  url: "https://esempio.it/l",
  uses: "candele" as const,
  note: null,
};

describe("archivio fragranze su D1", () => {
  it("aggiunge, modifica, rifiuta i doppioni senza badare alle maiuscole", async () => {
    const db = createTestDb();
    expect(await saveFragrance(db, null, input, 1)).toBe("ok");
    expect(await saveFragrance(db, null, { ...input, name: "lavanda" }, 1)).toBe("duplicate");
    expect(await saveFragrance(db, null, { ...input, name: "Ambra", uses: "entrambi" }, 1)).toBe(
      "ok",
    );
    const [ambra, lavanda] = await listFragrances(db);
    expect([ambra.name, lavanda.name]).toEqual(["Ambra", "Lavanda"]);
    expect(await saveFragrance(db, lavanda.id, { ...input, name: "Ambra" }, 1)).toBe("duplicate");
    expect(await saveFragrance(db, lavanda.id, { ...input, note: "ok" }, 1)).toBe("ok");
    expect(await saveFragrance(db, 999, input, 1)).toBe("missing");
    expect((await listFragrances(db))[1]).toMatchObject({
      name: "Lavanda",
      note: "ok",
      stock_g: 0,
    });
  });

  it("giacenza ed eliminazione", async () => {
    const db = createTestDb();
    await saveFragrance(db, null, input, 1);
    const [f] = await listFragrances(db);
    expect(await setFragranceStock(db, f.id, 12.5, 1)).toBe(true);
    expect((await listFragrances(db))[0].stock_g).toBe(12.5);
    expect(await setFragranceStock(db, f.id, 0, 1)).toBe(true);
    expect(await setFragranceStock(db, 999, 1, 1)).toBe(false);
    expect((await listFragrances(db))[0].stock_g).toBe(0);
    expect(await deleteFragrance(db, f.id)).toBe(true);
    expect(await deleteFragrance(db, f.id)).toBe(false);
    expect(await listFragrances(db)).toEqual([]);
  });
});
