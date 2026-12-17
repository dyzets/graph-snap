import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { encodeGraphJSON } from "../../../src/core/graph-json.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import {
  createShareLink,
  isSameAsLink,
  readShareLink,
} from "../../../src/share/share-link.ts";
import { editorStateArb } from "../../support/arbitraries.ts";

const hashOf = (url: string) => url.slice(url.indexOf("#"));

describe("share links of random graphs", () => {
  it("open as the same graph, with the same positions", async () => {
    await fc.assert(
      // Whole-number positions, which links keep exactly.
      fc.property(editorStateArb(), (state) => {
        const { url, withoutPositions } = createShareLink(state, "https://x/");
        const result = readShareLink(hashOf(url));
        if (result.kind !== "loaded") throw new Error(result.kind);
        expect(withoutPositions).toBe(false);
        expect(validateGraph(result.state.graph)).toEqual([]);
        // As text, because JSON does not tell -0 from 0.
        expect(JSON.stringify(encodeGraphJSON(result.state))).toBe(
          JSON.stringify(encodeGraphJSON(state)),
        );
        expect(isSameAsLink(state, result.state)).toBe(true);
      }),
    );
  });

  it("never throws, whatever the address holds", async () => {
    const base64 = fc.string({
      unit: fc.constantFrom(..."ABCabc019+-$% ".split("")),
      maxLength: 60,
    });
    await fc.assert(
      fc.property(fc.oneof(base64, fc.string()), (text) => {
        const { kind } = readShareLink(`#g=${text}`);
        expect(["loaded", "invalid"]).toContain(kind);
      }),
    );
  });

  it("notices a link that lost its end", async () => {
    await fc.assert(
      fc.property(editorStateArb(), fc.nat(), (state, cut) => {
        const hash = hashOf(createShareLink(state, "https://x/").url);
        const length = 3 + (cut % (hash.length - 5));
        expect(readShareLink(hash.slice(0, length)).kind).toBe("invalid");
      }),
    );
  });
});
