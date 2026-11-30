import { describe, expect, it } from "vitest";
import { decodeHtmlEntities } from "./html";

describe("decodifica entità HTML", () => {
  it("decodifica entità con nome e numeriche", () => {
    expect(decodeHtmlEntities("Bergamot &amp; Pepper")).toBe("Bergamot & Pepper");
    expect(decodeHtmlEntities("L&#8217;arancia")).toBe("L’arancia");
    expect(decodeHtmlEntities("Caff&#xE8;")).toBe("Caffè");
    expect(decodeHtmlEntities("Té Matcha")).toBe("Té Matcha");
  });
  it("lascia invariate le entità sconosciute", () => {
    expect(decodeHtmlEntities("a &foo; b")).toBe("a &foo; b");
  });
});
