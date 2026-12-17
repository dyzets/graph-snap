import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { placeNodes } from "../../../src/core/place-nodes.ts";
import { editorStateArb } from "../../support/arbitraries.ts";

describe("placeNodes", () => {
  it("gives every missing node a finite place, the same each time", async () => {
    await fc.assert(
      fc.property(editorStateArb(), ({ graph, layout }) => {
        const placed = placeNodes(graph, layout, { x: 0, y: 0 });
        expect([...placed.keys()].sort((a, b) => a - b)).toEqual(
          [...graph.nodes.keys()].filter((id) => !layout.has(id)),
        );
        for (const { x, y } of placed.values()) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
        }
        expect(placeNodes(graph, layout, { x: 0, y: 0 })).toEqual(placed);
      }),
    );
  });
});
