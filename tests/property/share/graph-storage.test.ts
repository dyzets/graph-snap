import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import {
  GRAPH_KEY,
  loadGraph,
  saveGraph,
} from "../../../src/share/graph-storage.ts";
import { editorStateArb } from "../../support/arbitraries.ts";
import { memoryStorage } from "../../support/memory-storage.ts";

describe("graph storage", () => {
  it("a loaded graph is valid and saves as the same data", async () => {
    await fc.assert(
      fc.property(editorStateArb(), (state) => {
        const storage = memoryStorage();
        saveGraph(storage, state);
        const saved = storage.getItem(GRAPH_KEY);

        const result = loadGraph(storage);
        if (result.kind !== "loaded") throw new Error(result.kind);
        expect(validateGraph(result.state.graph)).toEqual([]);
        saveGraph(storage, result.state);
        expect(storage.getItem(GRAPH_KEY)).toBe(saved);
      }),
    );
  });

  it("never throws on arbitrary saved data", async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (json) => {
        const { kind } = loadGraph(memoryStorage({ [GRAPH_KEY]: json }));
        expect(["loaded", "corrupt"]).toContain(kind);
      }),
    );
  });
});
