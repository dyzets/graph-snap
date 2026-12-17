import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { edgeShapes } from "../../../src/ui/canvas/edge-geometry.ts";
import { editorStateArb } from "../../support/arbitraries.ts";

describe("edge shapes", () => {
  it("draws every placed edge once, in order, with finite numbers", async () => {
    await fc.assert(
      fc.property(
        editorStateArb({ maxNodes: 5 }),
        fc.boolean(),
        ({ graph, layout }, stacked) => {
          // Nodes may lie exactly on top of each other.
          const positions = stacked
            ? new Map([...layout].map(([id, p]) => [id, { ...p, x: 0, y: 0 }]))
            : layout;
          const shapes = edgeShapes(graph, positions);
          expect(shapes.map(({ id }) => id)).toEqual(
            [...graph.edges.values()]
              .filter(({ u, v }) => layout.has(u) && layout.has(v))
              .map(({ id }) => id),
          );
          for (const { line, arrow, weight } of shapes) {
            expect(line + (arrow ?? "")).not.toMatch(/NaN|Infinity/);
            expect(arrow !== undefined).toBe(graph.directed);
            expect(weight !== undefined).toBe(graph.weighted);
            if (weight === undefined) continue;
            expect(Number.isFinite(weight.center.x + weight.center.y)).toBe(
              true,
            );
          }
        },
      ),
    );
  });

  it("never draws two edges on top of each other", async () => {
    await fc.assert(
      fc.property(
        editorStateArb({ maxNodes: 3, maxEdges: 12 }),
        ({ graph, layout }) => {
          const lines = edgeShapes(graph, layout).map(({ line }) => line);
          const places = new Set(
            [...layout.values()].map(({ x, y }) => `${String(x)} ${String(y)}`),
          );
          fc.pre(places.size === layout.size);
          expect(new Set(lines).size).toBe(lines.length);
        },
      ),
    );
  });
});
