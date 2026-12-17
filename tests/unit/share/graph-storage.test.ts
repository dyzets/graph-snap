import { describe, expect, it } from "vitest";
import {
  GRAPH_KEY,
  loadGraph,
  saveGraph,
} from "../../../src/share/graph-storage.ts";
import { buildGraph } from "../../support/build-graph.ts";
import { blockedStorage, memoryStorage } from "../../support/memory-storage.ts";

const state = {
  graph: buildGraph({ n: 2, edges: [[0, 1, 4]], weighted: true }),
  layout: new Map([[1, { x: 3, y: -2.5, pinned: true }]]),
};

describe("graph storage", () => {
  it("loads the graph and layout that were saved", () => {
    const storage = memoryStorage();
    expect(saveGraph(storage, state)).toBe(true);
    expect(loadGraph(storage)).toStrictEqual({ kind: "loaded", state });
  });

  it("finds nothing on the first visit", () => {
    expect(loadGraph(memoryStorage())).toEqual({ kind: "none" });
  });

  it.each(["", "{", "null", "[]", '{"v":1}', '{"v":99}'])(
    "reports corrupt data: %j",
    (json) => {
      expect(loadGraph(memoryStorage({ [GRAPH_KEY]: json }))).toEqual({
        kind: "corrupt",
      });
    },
  );

  it("survives blocked storage", () => {
    expect(saveGraph(blockedStorage, state)).toBe(false);
    expect(loadGraph(blockedStorage)).toEqual({ kind: "none" });
  });
});
