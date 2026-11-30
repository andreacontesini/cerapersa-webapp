import { describe, expect, it } from "vitest";
import { progressState } from "./progress";

describe("progressState", () => {
  it("mostra trascorso e tempo che manca", () => {
    const s = progressState(1200, 3500);
    expect(s.elapsed).toBe("1,2 s");
    expect(s.remaining).toBe("circa 2 s alla fine");
    expect(s.ratio).toBeCloseTo(0.9 * (1200 / 3500));
  });

  it("vicino alla fine o oltre la stima: quasi fatto, barra mai piena", () => {
    expect(progressState(3000, 3500).remaining).toBe("quasi fatto…");
    const late = progressState(20_000, 3500);
    expect(late.remaining).toBe("quasi fatto…");
    expect(late.ratio).toBeGreaterThan(0.9);
    expect(late.ratio).toBeLessThan(1);
  });

  it("parte da zero", () => {
    expect(progressState(0, 2000)).toEqual({
      elapsed: "0,0 s",
      remaining: "circa 2 s alla fine",
      ratio: 0,
    });
  });
});
