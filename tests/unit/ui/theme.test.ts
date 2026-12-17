import { describe, expect, it } from "vitest";
import { loadSettings } from "../../../src/share/settings-storage.ts";
import { createThemeStore, type ThemeName } from "../../../src/ui/theme.ts";
import { memoryStorage } from "../../support/memory-storage.ts";

function setup(osDark: boolean, storage = memoryStorage()) {
  const listeners: (() => void)[] = [];
  const os = {
    matches: osDark,
    addEventListener: (_: "change", listener: () => void) => {
      listeners.push(listener);
    },
  };
  let applied: ThemeName | undefined;
  const store = createThemeStore(storage, os, (chosen) => {
    applied = chosen;
  });
  return {
    storage,
    applied: () => applied,
    shown: () => store.getState().shown,
    toggle: () => {
      store.getState().toggle();
    },
    setOs: (dark: boolean) => {
      os.matches = dark;
      for (const listener of listeners) listener();
    },
  };
}

describe("theme", () => {
  it("follows the OS until it is switched by hand", () => {
    const { shown, applied, setOs, toggle } = setup(false);
    expect([shown(), applied()]).toEqual(["light", undefined]);
    setOs(true);
    expect([shown(), applied()]).toEqual(["dark", undefined]);
    toggle();
    expect([shown(), applied()]).toEqual(["light", "light"]);
    setOs(false);
    setOs(true);
    expect(shown()).toBe("light");
  });

  it("remembers the choice on the next visit", () => {
    const first = setup(false);
    first.toggle();
    const next = setup(false, first.storage);
    expect([next.shown(), next.applied()]).toEqual(["dark", "dark"]);
  });

  it("follows the OS again after switching back to its theme", () => {
    const { storage, toggle, applied, shown, setOs } = setup(false);
    toggle();
    toggle();
    expect(applied()).toBeUndefined();
    expect(loadSettings(storage)).toEqual({});
    setOs(true);
    expect(shown()).toBe("dark");
  });
});
