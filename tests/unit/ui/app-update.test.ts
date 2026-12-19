import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = () => void;

function fakeContainer(controlled: boolean) {
  const listeners: Listener[] = [];
  return {
    controller: controlled ? {} : null,
    addEventListener: (_type: "controllerchange", listener: Listener) => {
      listeners.push(listener);
    },
    takeOver: () => {
      for (const listener of listeners) listener();
    },
  };
}

// The module keeps its state for the page, so each test gets a fresh copy.
async function load() {
  vi.resetModules();
  return import("../../../src/ui/app-update.ts");
}

describe("a new version taking over the page", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("makes a page loaded under an older version outdated", async () => {
    const { watchForNewVersion, isOutdated } = await load();
    const container = fakeContainer(true);
    watchForNewVersion(container);
    expect(isOutdated()).toBe(false);
    container.takeOver();
    expect(isOutdated()).toBe(true);
  });

  it("does not count the first version taking over a first visit", async () => {
    const { watchForNewVersion, isOutdated } = await load();
    const container = fakeContainer(false);
    watchForNewVersion(container);
    container.takeOver();
    expect(isOutdated()).toBe(false);
  });

  it("does nothing without service workers", async () => {
    const { watchForNewVersion, isOutdated } = await load();
    watchForNewVersion(undefined);
    expect(isOutdated()).toBe(false);
  });
});
