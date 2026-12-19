import { describe, expect, it } from "vitest";
import {
  loadSettings,
  saveSettings,
  SETTINGS_KEY,
  updateSettings,
} from "../../../src/share/settings-storage.ts";
import { DEFAULT_APPEARANCE } from "../../../src/share/appearance.ts";
import { blockedStorage, memoryStorage } from "../../support/memory-storage.ts";

describe("settings storage", () => {
  it("loads what was saved", () => {
    const storage = memoryStorage();
    saveSettings(storage, { theme: "dark" });
    expect(loadSettings(storage)).toEqual({ theme: "dark" });
    saveSettings(storage, {});
    expect(loadSettings(storage)).toEqual({});
  });

  it.each(["", "{", "null", "3", "[]", '{"theme":"pink"}'])(
    "ignores bad data: %j",
    (json) => {
      expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: json }))).toEqual({});
    },
  );

  it("changes one setting without losing the others", () => {
    const storage = memoryStorage();
    const appearance = { ...DEFAULT_APPEARANCE, nodeSize: 60 };
    updateSettings(storage, { theme: "dark" });
    updateSettings(storage, { appearance });
    updateSettings(storage, { sidebarHidden: true });
    expect(loadSettings(storage)).toEqual({
      theme: "dark",
      appearance,
      sidebarHidden: true,
    });
    updateSettings(storage, { theme: undefined });
    expect(loadSettings(storage)).toEqual({ appearance, sidebarHidden: true });
  });

  it("gives sizes that are missing or out of range their default", () => {
    const load = (appearance: unknown) =>
      loadSettings(
        memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ appearance }) }),
      );
    expect(load({ nodeSize: 60, nodeBorder: 99, edgeWidth: "3" })).toEqual({
      appearance: { ...DEFAULT_APPEARANCE, nodeSize: 60 },
    });
    expect(load({ dotGrid: false })).toEqual({
      appearance: { ...DEFAULT_APPEARANCE, dotGrid: false },
    });
    for (const bad of [{ dotGrid: "no" }, null, 3, "x", [], { nodeSize: -1 }]) {
      expect(load(bad)).toEqual({});
    }
  });

  it("survives blocked storage", () => {
    saveSettings(blockedStorage, { theme: "dark" });
    expect(loadSettings(blockedStorage)).toEqual({});
  });
});
