import { describe, expect, it } from "vitest";
import {
  loadSettings,
  saveSettings,
  SETTINGS_KEY,
} from "../../../src/share/settings-storage.ts";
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

  it("survives blocked storage", () => {
    saveSettings(blockedStorage, { theme: "dark" });
    expect(loadSettings(blockedStorage)).toEqual({});
  });
});
