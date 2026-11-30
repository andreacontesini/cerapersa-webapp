import { describe, expect, it } from "vitest";
import { WooWriteBlockedError } from "./errors";
import { assertWriteAllowed, isTestMode } from "./guard";

describe("protezione del sito live", () => {
  it("con allowlist vuota (produzione) permette tutto", () => {
    expect(() => assertWriteAllowed([1, 2, 3], [])).not.toThrow();
    expect(isTestMode([])).toBe(false);
  });
  it("in modalità test permette solo i prodotti elencati", () => {
    expect(() => assertWriteAllowed([1228], [1228])).not.toThrow();
    expect(isTestMode([1228])).toBe(true);
  });
  it("blocca e indica i prodotti non permessi", () => {
    try {
      assertWriteAllowed([1228, 964, 964, 58], [1228]);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(WooWriteBlockedError);
      expect((e as WooWriteBlockedError).blockedIds).toEqual([964, 58]);
    }
  });
});
