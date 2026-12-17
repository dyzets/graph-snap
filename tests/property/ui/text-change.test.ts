import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { textChange } from "../../../src/ui/input/text-change.ts";

const textArb = fc
  .array(fc.constantFrom("1", "2", " ", "\n"), { maxLength: 12 })
  .map((chars) => chars.join(""));

describe("textChange", () => {
  it("turns one text into the other", async () => {
    await fc.assert(
      fc.property(textArb, textArb, (before, after) => {
        const { from, to, insert } = textChange(before, after);
        expect(from).toBeLessThanOrEqual(to);
        expect(before.slice(0, from) + insert + before.slice(to)).toBe(after);
      }),
    );
  });

  it("leaves the parts around one insertion alone", async () => {
    await fc.assert(
      fc.property(textArb, textArb, textArb, (head, added, tail) => {
        const { from, to, insert } = textChange(
          head + tail,
          head + added + tail,
        );
        expect(to).toBe(from);
        expect(insert).toHaveLength(added.length);
      }),
    );
  });
});
