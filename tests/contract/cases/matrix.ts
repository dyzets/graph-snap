import * as fc from "fast-check";
import type { ImportInput } from "../../../src/importers/types.ts";
import type { ContractCases } from "../importer.contract.ts";

const text = (...lines: string[]): ImportInput => ({
  kind: "text",
  text: lines.join("\n"),
});
const file = (...lines: string[]): ImportInput => ({
  kind: "file",
  file: new File([lines.join("\n")], "matrix.txt", { type: "text/plain" }),
});

// Mostly square matrices of small cells, so most inputs get past the shape checks.
const squareArb = fc
  .integer({ min: 1, max: 5 })
  .chain((n) =>
    fc.array(
      fc.array(fc.constantFrom(0, 0, 1, 2, -3, 0.5), {
        minLength: n,
        maxLength: n,
      }),
      { minLength: n, maxLength: n },
    ),
  )
  .map((rows) => rows.map((row) => row.join(" ")));
const lineArb = fc.oneof(
  fc
    .array(fc.integer({ min: -2, max: 4 }), { minLength: 1, maxLength: 5 })
    .map((ns) => ns.join(" ")),
  fc.constantFrom("", "# comment", "x", "1e400", "3"),
  fc.string({ maxLength: 8 }),
);
const textArb = fc
  .oneof(squareArb, fc.array(lineArb, { maxLength: 6 }))
  .map((lines) => lines.join("\n"));

export const matrixCases: ContractCases = {
  valid: [
    // Symmetric and all ones: undirected, unweighted.
    text("0 1 1", "1 0 0", "1 0 0"),
    // With the node count first.
    text("3", "0 1 1", "1 0 0", "1 0 0"),
    // Not symmetric, weighted, with a self-loop and a negative real cell.
    text("2 5 0", "0 0 -1.5", "0 0 0"),
    text("7"),
    file("// directed", "0 1", "0 0"),
  ],
  invalid: [
    text(""),
    text("# only a comment"),
    text("0 1", "1 x"),
    text("0 1", "1"),
    text("0 1 1", "1 0 0"),
    text("3", "0 1", "1 0"),
    text(...Array.from({ length: 51 }, () => "0 ".repeat(51).trim())),
    file("0 1 0", "1 0"),
  ],
  anyInput: fc.oneof(
    textArb.map((t): ImportInput => ({ kind: "text", text: t })),
    textArb.map((t): ImportInput => ({
      kind: "file",
      file: new File([t], "matrix.txt"),
    })),
  ),
};
