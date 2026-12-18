import { describe, expect, it } from "vitest";
import {
  ANALYTICS_HOST,
  countUrl,
  createAnalytics,
} from "../../../src/ui/analytics.ts";

function setup(code = "graphsnap", hostname = ANALYTICS_HOST, hash = "") {
  const location = { hostname, pathname: "/graph-snap/", hash };
  const sent: string[] = [];
  const analytics = createAnalytics({
    code,
    location,
    send: (url) => sent.push(url),
  });
  return { analytics, location, sent };
}

describe("analytics (D28, D58)", () => {
  it("counts the visit once by its path, and runs by event name", () => {
    const { analytics, sent } = setup();
    analytics.pageview();
    analytics.pageview();
    analytics.event("run:dijkstra");
    expect(sent).toEqual([
      "https://graphsnap.goatcounter.com/count?p=%2Fgraph-snap%2F",
      "https://graphsnap.goatcounter.com/count?p=run%3Adijkstra&e=true",
    ]);
  });

  it("sends nothing while the address holds a #hash, and counts the visit once it is gone", () => {
    const { analytics, location, sent } = setup(
      "graphsnap",
      ANALYTICS_HOST,
      "#g=abc",
    );
    analytics.pageview();
    analytics.event("run:bfs");
    expect(sent).toEqual([]);
    location.hash = "";
    analytics.pageview();
    expect(sent).toEqual([
      "https://graphsnap.goatcounter.com/count?p=%2Fgraph-snap%2F",
    ]);
  });

  it("is off without a site code, on another host, or with a code that is not one", () => {
    for (const [code, hostname] of [
      ["", ANALYTICS_HOST],
      ["graphsnap", "localhost"],
      ["evil.example.com/x?", ANALYTICS_HOST],
    ] as const) {
      const { analytics, sent } = setup(code, hostname);
      analytics.pageview();
      analytics.event("run:bfs");
      expect(sent).toEqual([]);
    }
  });

  it("puts only the path or event name in the request", () => {
    const url = new URL(countUrl("graphsnap", "/graph-snap/", false));
    expect([...url.searchParams.keys()]).toEqual(["p"]);
    expect(url.hash).toBe("");
    expect([
      ...new URL(countUrl("graphsnap", "run:bfs", true)).searchParams.keys(),
    ]).toEqual(["p", "e"]);
  });
});
