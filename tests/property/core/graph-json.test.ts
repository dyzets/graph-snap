import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  decodeGraphJSON,
  encodeGraphJSON,
} from "../../../src/core/graph-json.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { editorStateArb } from "../../support/arbitraries.ts";
import { snapshot } from "../../support/editor-state.ts";

const FIELDS = [
  "v",
  "directed",
  "weighted",
  "indexBase",
  "n",
  "edges",
  "pos",
  "labels",
  "colors",
] as const;

describe("GraphJSON", () => {
  it("survives a round trip through JSON text, apart from edge ids", async () => {
    await fc.assert(
      fc.property(editorStateArb(), (state) => {
        const text = JSON.stringify(encodeGraphJSON(state));
        const result = decodeGraphJSON(JSON.parse(text));
        if (!result.ok) throw new Error(result.error.msg);

        const before = snapshot(state);
        expect(snapshot(result.state)).toStrictEqual({
          ...before,
          nextEdgeId: before.edges.length,
          edges: before.edges.map(([, edge], id) => [
            id,
            // JSON has no -0, so it comes back as 0.
            { ...edge, id, ...(edge.w === 0 ? { w: 0 } : {}) },
          ]),
        });
      }),
    );
  });

  it("never throws, and anything accepted is valid, for arbitrary values", async () => {
    await fc.assert(
      fc.property(fc.anything(), (value) => {
        const result = decodeGraphJSON(value);
        if (result.ok) expect(validateGraph(result.state.graph)).toEqual([]);
      }),
    );
  });

  // Random values almost never get past the first checks, so also damage valid data.
  it("never throws, and anything accepted is valid, when one field is damaged", async () => {
    const damage = fc.oneof(
      fc.jsonValue(),
      fc.integer({ min: -2, max: 20 }),
      fc.array(fc.array(fc.oneof(fc.integer(), fc.constant(null)))),
    );
    await fc.assert(
      fc.property(
        editorStateArb(),
        fc.constantFrom(...FIELDS),
        damage,
        (state, field, value) => {
          const result = decodeGraphJSON({
            ...encodeGraphJSON(state),
            [field]: value,
          });
          if (result.ok) expect(validateGraph(result.state.graph)).toEqual([]);
        },
      ),
    );
  });
});
