import { describe, expect, it } from "vitest";
import { LoginThrottle } from "./throttle";

describe("rallentamento dei tentativi di login", () => {
  it("nessuna attesa al primo tentativo", () => {
    expect(new LoginThrottle().delayFor("1.2.3.4", 0)).toBe(0);
  });

  it("l'attesa raddoppia a ogni errore, fino a 10 secondi", () => {
    const t = new LoginThrottle();
    const delays = [];
    for (let i = 0; i < 7; i++) {
      t.recordFailure("ip", 1000);
      delays.push(t.delayFor("ip", 1000));
    }
    expect(delays).toEqual([500, 1000, 2000, 4000, 8000, 10000, 10000]);
  });

  it("si azzera dopo un accesso riuscito o dopo 15 minuti", () => {
    const t = new LoginThrottle();
    t.recordFailure("ip", 0);
    t.recordFailure("ip", 0);
    t.recordSuccess("ip");
    expect(t.delayFor("ip", 0)).toBe(0);
    t.recordFailure("ip", 0);
    expect(t.delayFor("ip", 15 * 60 * 1000 + 1)).toBe(0);
  });

  it("tiene separati gli indirizzi", () => {
    const t = new LoginThrottle();
    t.recordFailure("a", 0);
    expect(t.delayFor("b", 0)).toBe(0);
  });
});
