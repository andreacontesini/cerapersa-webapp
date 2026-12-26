import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateRangeShort,
  formatEventDateShort,
  formatDateTime,
  formatEventDate,
  formatLongDate,
  formatTime,
  isoDateInRome,
  parseWooGmt,
} from "./time";

describe("fuso orario Europe/Rome", () => {
  it("converte da UTC all'ora italiana in inverno (UTC+1)", () => {
    const d = new Date("2026-11-30T13:05:00Z");
    expect(formatTime(d)).toBe("14:05");
    expect(formatDate(d)).toBe("30/11/2026");
    expect(formatDateTime(d)).toBe("30/11/2026 14:05");
  });

  it("converte in estate (UTC+2)", () => {
    expect(formatTime(new Date("2026-07-15T08:00:00Z"))).toBe("10:00");
  });

  it("dopo la mezzanotte italiana la data è già il giorno dopo", () => {
    // 23:30 UTC del 30/11 = 00:30 dell'1/12 in Italia
    expect(isoDateInRome(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(formatLongDate(new Date("2026-11-30T23:30:00Z"))).toBe("1 dicembre 2026");
  });

  it("interpreta le date GMT di WooCommerce come UTC", () => {
    expect(parseWooGmt("2026-11-30T13:05:00").toISOString()).toBe("2026-11-30T13:05:00.000Z");
    expect(parseWooGmt("2026-11-30T13:05:00Z").toISOString()).toBe("2026-11-30T13:05:00.000Z");
  });
});

describe("data dell'evento", () => {
  it("scrive la data per esteso senza spostarla di giorno", () => {
    expect(formatEventDate("2026-12-08")).toBe("martedì 8 dicembre 2026");
    expect(formatEventDate("2026-03-29")).toBe("domenica 29 marzo 2026");
  });
});

describe("formatDateRangeShort", () => {
  it("un giorno, più giorni nello stesso mese o a cavallo di due mesi", () => {
    expect(formatDateRangeShort("2025-04-27", null)).toBe(formatEventDateShort("2025-04-27"));
    expect(formatDateRangeShort("2025-12-07", "2025-12-08")).toBe(
      `7–${formatEventDateShort("2025-12-08")}`,
    );
    expect(formatDateRangeShort("2025-09-30", "2025-10-01")).toBe(
      `${formatEventDateShort("2025-09-30")} – ${formatEventDateShort("2025-10-01")}`,
    );
  });
});
