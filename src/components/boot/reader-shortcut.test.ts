import { describe, expect, it } from "vitest";
import { isReaderShortcut } from "./reader-shortcut";

const key = (over: Partial<KeyboardEvent>) =>
  ({
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    code: "",
    key: "",
    ...over,
  }) as KeyboardEvent;

describe("scorciatoia della modalità Lettura", () => {
  it("solo ⌘⇧R, anche con tastiere diverse", () => {
    expect(isReaderShortcut(key({ metaKey: true, shiftKey: true, code: "KeyR", key: "R" }))).toBe(
      true,
    );
    expect(isReaderShortcut(key({ metaKey: true, shiftKey: true, code: "KeyP", key: "R" }))).toBe(
      true,
    );
    expect(isReaderShortcut(key({ metaKey: true, code: "KeyR", key: "r" }))).toBe(false);
    expect(
      isReaderShortcut(
        key({ metaKey: true, shiftKey: true, altKey: true, code: "KeyR", key: "R" }),
      ),
    ).toBe(false);
    expect(isReaderShortcut(key({ ctrlKey: true, shiftKey: true, code: "KeyR", key: "R" }))).toBe(
      false,
    );
  });
});
