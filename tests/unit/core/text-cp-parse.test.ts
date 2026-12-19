import { describe, expect, it } from "vitest";
import { MAX_EDGES, MAX_NODES } from "../../../src/core/limits.ts";
import {
  parseCpText,
  type ParseOptions,
  type ParseResult,
} from "../../../src/core/text-cp/index.ts";
import en from "../../../src/i18n/en.json" with { type: "json" };

const parse = (lines: string[], options?: ParseOptions) =>
  parseCpText(lines.join("\n"), options);

/** Edges as [u, v] or [u, v, w] with internal 0-based nodes. */
const edges = ({ graph }: ParseResult) =>
  [...(graph?.edges.values() ?? [])].map(({ u, v, w }) =>
    w === undefined ? [u, v] : [u, v, w],
  );
const nodeCount = ({ graph }: ParseResult) => graph?.nodes.size;
const problems = ({ diagnostics }: ParseResult) =>
  diagnostics.map(
    ({ line, msg }) => `${String(line)} ${msg.replace("textCp.", "")}`,
  );

describe("header detection (spec 3.1, D19)", () => {
  it("reads `3 3` with 2 edges in 1..3 as a header missing 1 edge", () => {
    const result = parse(["3 3", "1 2", "2 3"]);
    expect(result.detection.header).toBe("n-m");
    expect(nodeCount(result)).toBe(3);
    expect(result.diagnostics).toStrictEqual([
      {
        line: 1,
        severity: "warning",
        msg: "textCp.warning.missingEdges",
        args: { expected: 3, actual: 2 },
      },
    ]);
  });

  it("reads `3 3` followed by 5 edges as a self-loop on node 3", () => {
    const result = parse(["3 3", "1 2", "2 3", "1 3", "1 1", "2 2"]);
    expect(result.detection.header).toBe("none");
    expect(edges(result)[0]).toEqual([2, 2]);
    expect(edges(result)).toHaveLength(6);
  });

  it("reads `5` followed by 4 edges as a 5-node tree", () => {
    const result = parse(["5", "1 2", "1 3", "3 4", "3 5"]);
    expect(result.detection.header).toBe("n");
    expect([nodeCount(result), edges(result).length]).toEqual([5, 4]);
    expect(result.diagnostics).toEqual([]);
  });

  it("has no tree header when there are n edges or a node past n", () => {
    expect(parse(["2", "1 2", "2 1"]).detection.header).toBe("none");
    expect(parse(["2", "1 3"]).detection.header).toBe("none");
  });

  it("has no header when the nodes mix 0 and n", () => {
    expect(parse(["3 2", "0 1", "2 3"]).detection.header).toBe("none");
  });

  it("has no header when the first line has 3 numbers", () => {
    const result = parse(["1 2 5", "2 3 1"]);
    expect(result.detection).toEqual({
      header: "none",
      indexBase: 1,
      weighted: true,
    });
    expect(edges(result)).toEqual([
      [0, 1, 5],
      [1, 2, 1],
    ]);
  });

  it("looks past comments and blank lines for the header", () => {
    const result = parse(["# sample", "", "  // more", "2 1", "", "1 2"]);
    expect(result.detection.header).toBe("n-m");
    expect(edges(result)).toEqual([[0, 1]]);
  });
});

describe("numbering, weights and node count", () => {
  it("is 0-based as soon as a node 0 appears, not counting the header", () => {
    expect(parse(["3 1", "0 2"]).detection.indexBase).toBe(0);
    expect(parse(["3 0"]).detection.indexBase).toBe(1);
  });

  it("is weighted when 3-column lines are at least as many as 2-column ones", () => {
    const tie = parse(["3 2", "1 2 7", "2 3"]);
    expect(tie.detection.weighted).toBe(true);
    expect(edges(tie)).toEqual([[0, 1, 7]]);
    expect(problems(tie)).toEqual([
      "1 warning.missingEdges",
      "3 error.wrongColumns",
    ]);
    expect(parse(["3 3", "1 2 7", "2 3", "1 3"]).detection.weighted).toBe(
      false,
    );
  });

  it.each([[""], ["3 3"], ["# only a comment"]])(
    "is unweighted without edges: %j (D32)",
    (text) => {
      expect(parseCpText(text).detection.weighted).toBe(false);
    },
  );

  it("gives an empty graph for an empty text", () => {
    const result = parse([""]);
    expect(nodeCount(result)).toBe(0);
    expect(result.diagnostics).toEqual([]);
  });

  it("creates the nodes in between when there is no header (D16)", () => {
    const result = parse(["2 5", "1 2", "6"]);
    expect(result.detection.header).toBe("none");
    expect(nodeCount(result)).toBe(6);
  });

  it("is undirected unless the caller says so", () => {
    expect(parse(["1 2 1"]).graph?.directed).toBe(false);
    expect(parse(["1 2 1"], { directed: true }).graph?.directed).toBe(true);
  });

  it("reads tabs, CRLF, signs, decimals and exponents", () => {
    const result = parseCpText("1\t2  -1.5\r\n2 3 +.5\r\n3 1 1e3\r\n");
    expect(edges(result)).toEqual([
      [0, 1, -1.5],
      [1, 2, 0.5],
      [2, 0, 1000],
    ]);
    expect(result.diagnostics).toEqual([]);
  });
});

describe("lines that cannot be read", () => {
  it.each([
    ["2 x", "notANumber"],
    ["2 0x3", "notANumber"],
    ["2 3 Infinity", "notANumber"],
    ["2 3 1e999", "notANumber"],
    ["2,3", "notANumber"],
    ["2 -3", "negativeNode"],
    ["2 1.5", "fractionalNode"],
    ["1 2 3 4", "tooManyColumns"],
  ])("skips `%s` and keeps the header (D32)", (bad, code) => {
    const result = parse(["3 2", "1 2", bad, "2 3"]);
    expect(result.detection).toEqual({
      header: "n-m",
      indexBase: 1,
      weighted: false,
    });
    expect(edges(result)).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(problems(result)).toEqual([`3 error.${code}`]);
  });

  it("does not take the second line as the header when the first is bad", () => {
    const result = parse(["x y", "3 1", "1 2"]);
    expect(result.detection.header).toBe("none");
    expect(edges(result)).toEqual([
      [2, 0],
      [0, 1],
    ]);
  });
});

describe("overrides", () => {
  it("header none reads the header as an edge", () => {
    const result = parse(["3 2", "1 2", "2 3"], {
      overrides: { header: "none" },
    });
    expect(edges(result)).toEqual([
      [2, 1],
      [0, 1],
      [1, 2],
    ]);
  });

  it("a forced header marks extra edges and nodes outside its range", () => {
    const result = parse(["2 1", "1 3", "1 2", "2 1"], {
      overrides: { header: "n-m" },
    });
    expect(nodeCount(result)).toBe(2);
    expect(edges(result)).toEqual([[0, 1]]);
    expect(problems(result)).toEqual([
      "2 error.nodeOutsideHeader",
      "4 error.extraEdge",
    ]);
  });

  it("a first line that cannot be the forced header is an error", () => {
    const result = parse(["1 2 5", "2 3 1"], { overrides: { header: "n-m" } });
    expect(problems(result)).toEqual(["1 error.notAHeader"]);
    expect(edges(result)).toEqual([[1, 2, 1]]);
  });

  it("forcing 1-based marks lines that use node 0", () => {
    const result = parse(["0 1 1", "1 2 1"], { overrides: { indexBase: 1 } });
    expect(problems(result)).toEqual(["1 error.nodeBelowBase"]);
    expect(edges(result)).toEqual([[0, 1, 1]]);
  });

  it("forcing 0-based shifts nothing", () => {
    const result = parse(["1 2 1"], { overrides: { indexBase: 0 } });
    expect(nodeCount(result)).toBe(3);
    expect(edges(result)).toEqual([[1, 2, 1]]);
  });

  it("forcing unweighted marks 3-column lines", () => {
    const result = parse(["1 2 5", "2 3"], { overrides: { weighted: false } });
    expect(problems(result)).toEqual(["1 error.wrongColumns"]);
  });
});

describe("text over the size limit (D32)", () => {
  it.each([
    [
      "a header with too many nodes",
      ["200000 200000", "1 2"],
      "1 error.tooManyNodes",
    ],
    [
      "a huge node without a header",
      ["1 2 1", "1 1000000000 1"],
      "2 error.tooManyNodes",
    ],
    [
      "one edge too many",
      [
        `2 ${String(MAX_EDGES + 1)}`,
        ...Array<string>(MAX_EDGES + 1).fill("1 2"),
      ],
      `${String(MAX_EDGES + 2)} error.tooManyEdges`,
    ],
  ])("gives no graph for %s", (_name, lines, problem) => {
    const result = parse(lines);
    expect(result.graph).toBeUndefined();
    expect(problems(result)).toEqual([problem]);
  });

  it("accepts a graph exactly at the limits", () => {
    const header = `${String(MAX_NODES)} ${String(MAX_EDGES)}`;
    const result = parse([header, ...Array<string>(MAX_EDGES).fill("1 2")]);
    expect([nodeCount(result), edges(result).length]).toEqual([
      MAX_NODES,
      MAX_EDGES,
    ]);
    expect(nodeCount(parse([`1 ${String(MAX_NODES)} 1`]))).toBe(MAX_NODES);
  });
});

it("every message exists in en.json and gets the arguments it uses", () => {
  const huge = ["2 10001", ...Array<string>(MAX_EDGES + 1).fill("1 2")];
  const results = [
    parse(["3 2", "1 x", "2 -3", "2 1.5", "1 2 3 4", "1 2 9", "1 3"]),
    parse(["2 1", "1 3", "1 2", "2 1"], { overrides: { header: "n-m" } }),
    parse(["1 2 5"], { overrides: { header: "n" } }),
    parse(["0 1 1"], { overrides: { indexBase: 1 } }),
    parse(["1 2", "2 3 4", "1 3"], {
      overrides: { header: "none", weighted: false },
    }),
    parse(["9999999"]),
    parse(huge),
    parse(["2 1", "a b", "a b c d", "a b 5", "a b x", "a b"], {
      overrides: { header: "n-m", names: true, weighted: false },
    }),
    parse(["2 1", "a c", "b c"], { overrides: { header: "n-m" } }),
    parse([`a ${"b".repeat(17)}`, "a c"]),
  ];
  const seen = new Set<string>();
  for (const { msg, severity, args } of results.flatMap((r) => r.diagnostics)) {
    const code = msg.slice(`textCp.${severity}.`.length);
    const text = new Map(Object.entries(en.textCp[severity])).get(code);
    if (text === undefined) throw new Error(`${msg} is not in en.json`);
    for (const [, name] of text.matchAll(/\{\{(\w+)\}\}/g)) {
      expect(Object.keys(args ?? {}), msg).toContain(name);
    }
    seen.add(code);
  }
  expect([...seen].sort()).toEqual(
    [...Object.keys(en.textCp.error), ...Object.keys(en.textCp.warning)].sort(),
  );
});
