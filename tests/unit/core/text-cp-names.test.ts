import { describe, expect, it } from "vitest";
import { MAX_NODES } from "../../../src/core/limits.ts";
import {
  type DetectionOverrides,
  parseCpText,
} from "../../../src/core/text-cp/index.ts";

function read(lines: readonly string[], overrides: DetectionOverrides = {}) {
  const { graph, detection, diagnostics } = parseCpText(lines.join("\n"), {
    overrides,
  });
  return {
    names: [...(graph?.nodes.values() ?? [])].map(({ label }) => label),
    edges: [...(graph?.edges.values() ?? [])].map(({ u, v, w }) =>
      w === undefined ? [u, v] : [u, v, w],
    ),
    named: detection.names === true,
    header: detection.header,
    weighted: detection.weighted,
    problems: diagnostics.map(({ line, msg }) => `${String(line)} ${msg}`),
  };
}

describe("text with names (D64)", () => {
  it("makes a node of every name, in the order they appear", () => {
    expect(read(["Hanoi Hue 5", "Hue Vinh 2.5", "Paris"])).toEqual({
      names: ["Hanoi", "Hue", "Vinh", "Paris"],
      edges: [
        [0, 1, 5],
        [1, 2, 2.5],
      ],
      named: true,
      header: "none",
      weighted: true,
      problems: [],
    });
  });

  it("reads single characters, and numbers beside names", () => {
    expect(read(["a b", "b 7", "7 a"])).toMatchObject({
      names: ["a", "b", "7"],
      edges: [
        [0, 1],
        [1, 2],
        [2, 0],
      ],
      named: true,
      problems: [],
    });
  });

  it("tells names apart by case, and takes any script", () => {
    expect(read(["A a", "Huế 東京"]).names).toEqual(["A", "a", "Huế", "東京"]);
  });

  it("reads a header, and numbers the nodes that no line names", () => {
    expect(read(["4 2", "a b", "b 3"])).toMatchObject({
      names: ["a", "b", "3", "4"],
      header: "n-m",
      problems: [],
    });
    expect(read(["3", "root left", "root right"])).toMatchObject({
      names: ["root", "left", "right"],
      header: "n",
      problems: [],
    });
  });

  it.each([
    ["a typo among numbers", ["3 2", "1 x", "2 3"]],
    ["one word under a header", ["3 0", "x"]],
    ["only numbers", ["1 2", "2 3"]],
    ["nothing", [""]],
  ])("still reads %s as numbers", (_name, lines) => {
    expect(read(lines).named).toBe(false);
  });

  it("follows the user's choice either way", () => {
    expect(read(["10 20", "20 30"], { names: true })).toMatchObject({
      names: ["10", "20", "30"],
      edges: [
        [0, 1],
        [1, 2],
      ],
    });
    expect(read(["a b"], { names: false })).toMatchObject({
      names: [],
      problems: ["1 textCp.error.notANumber"],
    });
  });

  it("marks the lines it cannot read and keeps the others", () => {
    const long = "x".repeat(17);
    expect(read(["a b", "a b c d", "a c 5", `a ${long}`, "b c"])).toMatchObject(
      {
        names: ["a", "b", "c"],
        problems: [
          "2 textCp.error.tooManyParts",
          "3 textCp.error.wrongParts",
          "4 textCp.error.nameTooLong",
        ],
      },
    );
    expect(
      read(["2 2", "a b", "b c", "a b"], { header: "n-m" }).problems,
    ).toEqual(["3 textCp.error.tooManyNames"]);
    expect(read(["2 1", "a b", "b a"], { header: "n-m" }).problems).toEqual([
      "3 textCp.error.extraEdge",
    ]);
  });

  it("gives no graph over the limit", () => {
    const lines = Array.from(
      { length: MAX_NODES + 1 },
      (_, i) => `v${String(i)}`,
    );
    expect(parseCpText(lines.join("\n")).graph).toBeUndefined();
    expect(parseCpText(lines.slice(1).join("\n")).graph?.nodes.size).toBe(
      MAX_NODES,
    );
  });
});
