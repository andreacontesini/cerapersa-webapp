import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime, isoDateInRome, parseWooGmt } from "./time";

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
  });

  it("interpreta le date GMT di WooCommerce come UTC", () => {
    expect(parseWooGmt("2026-11-30T13:05:00").toISOString()).toBe("2026-11-30T13:05:00.000Z");
    expect(parseWooGmt("2026-11-30T13:05:00Z").toISOString()).toBe("2026-11-30T13:05:00.000Z");
  });
});
