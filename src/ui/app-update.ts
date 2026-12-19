/**
 * A new version takes over open tabs as soon as it is installed (D56). An open tab keeps
 * running the old code, but the files it has not loaded yet, such as a worker started
 * again after a cancel, are gone from the cache and the server. Failures then ask for a
 * reload instead of blaming the connection.
 */
let outdated = false;

/** The part of ServiceWorkerContainer used here; replaceable in tests. */
interface Container {
  readonly controller: object | null;
  addEventListener(type: "controllerchange", listener: () => void): void;
}

export function watchForNewVersion(container: Container | undefined): void {
  if (container === undefined) return;
  // A first visit gets a controller too, when the first version takes over: no update.
  const updating = container.controller !== null;
  container.addEventListener("controllerchange", () => {
    if (updating) outdated = true;
  });
}

/** A newer version took over this tab after it was loaded. */
export const isOutdated = (): boolean => outdated;
