import { describe, expect, it } from "vitest";
import { directSaleTime } from "./direct-sales";

describe("data della vendita diretta", () => {
  const now = new Date("2026-12-07T15:30:00Z");

  it("vuota o oggi: adesso", () => {
    expect(directSaleTime(undefined, now)).toEqual({ ok: true, createdAt: now.toISOString() });
    expect(directSaleTime("2026-12-07", now)).toEqual({ ok: true, createdAt: now.toISOString() });
  });

  it("un giorno passato: a mezzogiorno di quel giorno", () => {
    expect(directSaleTime("2026-12-01", now)).toEqual({
      ok: true,
      createdAt: "2026-12-01T12:00:00.000Z",
    });
  });

  it("rifiuta date future, troppo vecchie o non valide", () => {
    expect(directSaleTime("2026-12-08", now).ok).toBe(false);
    expect(directSaleTime("2025-11-01", now).ok).toBe(false);
    expect(directSaleTime("2026-13-40", now).ok).toBe(false);
    expect(directSaleTime("ieri", now).ok).toBe(false);
  });
});
