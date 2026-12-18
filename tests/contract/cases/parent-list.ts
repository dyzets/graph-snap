import * as fc from "fast-check";
import type { ImportInput } from "../../../src/importers/types.ts";
import type { ContractCases } from "../importer.contract.ts";

const text = (...lines: string[]): ImportInput => ({
  kind: "text",
  text: lines.join("\n"),
});
const file = (...lines: string[]): ImportInput => ({
  kind: "file",
  file: new File([lines.join("\n")], "tree.txt", { type: "text/plain" }),
});

// Small values, -1 and 0 included, so most inputs reach the tree checks.
const lineArb = fc.oneof(
  fc
    .array(fc.integer({ min: -2, max: 8 }), { minLength: 1, maxLength: 6 })
    .map((ns) => ns.join(" ")),
  fc.constantFrom("", "# comment", "1.5", "x", "2001"),
  fc.string({ maxLength: 8 }),
);
const textArb = fc
  .array(lineArb, { maxLength: 6 })
  .map((lines) => lines.join("\n"));

export const parentListCases: ContractCases = {
  valid: [
    // Short form, 1-based (p[2..n]), with and without the node count.
    text("1 1 2 2"),
    text("5", "1 1 2 2"),
    // Short form, 0-based (p[1..n-1]).
    text("4", "0 0 1"),
    // Root-marked, 0-based and 1-based.
    text("-1 0 0 1"),
    text("3", "2 0 2"),
    // Fits both 1-based root-marked and 0-based short: read with a warning.
    text("0 1 1"),
    file("# tree", "6", "1 1 2", "2 3"),
  ],
  invalid: [
    text(""),
    text("# only a comment"),
    text("1 x 2"),
    text("1 1.5"),
    text("1 2 9"),
    text("-1 0 -1"),
    text("3", "1 2 3"),
    text("2 3 1"),
    file("1 1", "2 y"),
  ],
  anyInput: fc.oneof(
    textArb.map((t): ImportInput => ({ kind: "text", text: t })),
    textArb.map((t): ImportInput => ({
      kind: "file",
      file: new File([t], "tree.txt"),
    })),
  ),
};
