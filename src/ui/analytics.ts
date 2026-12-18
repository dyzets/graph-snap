// Cookieless counts for the success metrics of spec section 1, sent to GoatCounter (D28, D58).
// No script of theirs is loaded: the page sends GoatCounter's count request itself, holding
// only the path or the event name. Nothing is sent while the address has a #hash, which may
// hold a graph.

/** The deployed site; anywhere else (dev, e2e, Lighthouse) nothing is sent. */
export const ANALYTICS_HOST = "dyzets.github.io";

export interface AnalyticsEnv {
  /** The GoatCounter site code; empty turns analytics off. */
  readonly code: string;
  readonly location: Pick<Location, "hostname" | "pathname" | "hash">;
  /** Sends a request with no body, which the page does not wait for. */
  readonly send: (url: string) => void;
}

export interface Analytics {
  /** Counts the visit once, as soon as the address has no #hash. Safe to call often. */
  readonly pageview: () => void;
  /** Counts an event such as `run:dijkstra`; dropped while the address has a #hash. */
  readonly event: (name: string) => void;
}

/** GoatCounter's count endpoint, with the path or event name and nothing else. */
export function countUrl(code: string, path: string, isEvent: boolean): string {
  const params = new URLSearchParams({ p: path });
  if (isEvent) params.set("e", "true");
  return `https://${code}.goatcounter.com/count?${params.toString()}`;
}

export function createAnalytics({
  code,
  location,
  send,
}: AnalyticsEnv): Analytics {
  const on = /^[a-z0-9-]+$/.test(code) && location.hostname === ANALYTICS_HOST;
  // Read at send time: a link's graph stays in the hash until it is answered (D48).
  const canSend = () => on && location.hash === "";
  let counted = false;
  return {
    pageview: () => {
      if (counted || !canSend()) return;
      counted = true;
      send(countUrl(code, location.pathname, false));
    },
    event: (name) => {
      if (canSend()) send(countUrl(code, name, true));
    },
  };
}

/** Analytics for this page, with the site code of the build. */
export function browserAnalytics(): Analytics {
  return createAnalytics({
    code: import.meta.env.VITE_GOATCOUNTER_CODE ?? "",
    location,
    // A beacon is how GoatCounter's own script sends; one refused (offline) is dropped.
    send: (url) => {
      navigator.sendBeacon(url);
    },
  });
}
