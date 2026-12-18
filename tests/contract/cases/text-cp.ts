import * as fc from "fast-check";
import type { ImportInput } from "../../../src/importers/types.ts";
import type { ContractCases } from "../importer.contract.ts";

const text = (...lines: string[]): ImportInput => ({
  kind: "text",
  text: lines.join("\n"),
});
const file = (...lines: string[]): ImportInput => ({
  kind: "file",
  file: new File([lines.join("\n")], "graph.txt", { type: "text/plain" }),
});

// Lines near the CP format, so the parser goes past the first line most of the time.
const lineArb = fc.oneof(
  fc
    .array(fc.integer({ min: -2, max: 12 }), { minLength: 1, maxLength: 4 })
    .map((ns) => ns.join(" ")),
  fc
    .array(
      fc.oneof(
        fc.constant("1.5"),
        fc.constant("x"),
        fc.constant("1e3"),
        fc.constant("2001"),
      ),
      {
        minLength: 1,
        maxLength: 3,
      },
    )
    .map((ts) => ts.join(" ")),
  fc.constantFrom("", "# comment", "// comment", "  "),
  fc.string({ maxLength: 12 }),
);
const textArb = fc
  .array(lineArb, { maxLength: 12 })
  .map((lines) => lines.join("\n"));

export const textCpCases: ContractCases = {
  valid: [
    text("3 2", "1 2", "2 3"),
    text("0 1 5", "1 2 7", "2 0 1.5"),
    text("4", "1 2", "1 3", "1 4"),
    // A line that cannot be read, a wrong column count and a missing edge: all warnings.
    text("3 3", "1 2", "x y", "2 3 4 5"),
    file("2 1", "1 2"),
    file("# a comment", "", "5 6", "6 7"),
  ],
  invalid: [
    text(""),
    text("# only a comment"),
    text("x y", "1.5 2"),
    // Over the node limit, with an unreadable line after the one that crosses it.
    text("1 2", "2 2500", "x y"),
    text("2001 1", "1 2"),
    file(""),
  ],
  anyInput: fc.oneof(
    textArb.map((t): ImportInput => ({ kind: "text", text: t })),
    textArb.map((t): ImportInput => ({
      kind: "file",
      file: new File([t], "graph.txt"),
    })),
  ),
};
