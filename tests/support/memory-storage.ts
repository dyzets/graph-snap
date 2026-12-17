import type { KeyValueStorage } from "../../src/share/graph-storage.ts";

export function memoryStorage(
  entries: Readonly<Record<string, string>> = {},
): KeyValueStorage {
  const items = new Map(Object.entries(entries));
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

/** A browser that blocks storage, or has no room left. */
export const blockedStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};
