import { describe, expect, it } from "vitest";
import { makeEvent, parseEventInput } from "./event-input";

describe("dati del nuovo evento", () => {
  it("accetta nome e data validi, togliendo gli spazi", () => {
    const r = parseEventInput({ name: "  Mercatino di Natale  ", date: "2026-12-08" });
    expect(r).toEqual({
      ok: true,
      value: { name: "Mercatino di Natale", date: "2026-12-08", location: null },
    });
    expect(
      parseEventInput({ name: "Fiera", date: "2026-12-08", location: " Bergamo " }),
    ).toMatchObject({
      ok: true,
      value: { location: "Bergamo" },
    });
  });

  it("segnala nome mancante e data non valida", () => {
    const r = parseEventInput({ name: "   ", date: "2026-02-30" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.name).toBe("Scrivi il nome del mercatino");
      expect(r.errors.date).toBe("Data non valida");
    }
  });

  it("rifiuta nomi troppo lunghi e valori mancanti", () => {
    expect(parseEventInput({ name: "x".repeat(81), date: "2026-12-08" }).ok).toBe(false);
    expect(parseEventInput({ name: null, date: null }).ok).toBe(false);
    expect(parseEventInput({ name: "Fiera", date: "08/12/2026" }).ok).toBe(false);
  });

  it("crea l'evento con un id univoco, o mantiene quello dato", () => {
    const a = makeEvent({ name: "Fiera", date: "2026-12-08", location: null });
    const b = makeEvent({ name: "Fiera", date: "2026-12-08", location: null });
    expect(a.id).not.toBe(b.id);
    expect(makeEvent({ name: "Fiera", date: "2026-12-08", location: null }, "id-1").id).toBe(
      "id-1",
    );
  });
});
