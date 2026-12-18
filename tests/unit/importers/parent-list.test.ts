import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import { MAX_NODES } from "../../../src/core/limits.ts";
import en from "../../../src/i18n/en.json" with { type: "json" };
import { ImportError } from "../../../src/importers/import-error.ts";
import { parseParentList } from "../../../src/importers/parent-list.ts";

const failure = (text: string) => {
  try {
    parseParentList(text);
  } catch (error) {
    if (error instanceof ImportError) {
      return { ...error.reason, line: error.line };
    }
    throw error;
  }
  throw new Error(`no ImportError for ${text}`);
};

/** Labels as written: [parent, child] per edge, in edge order. */
const tree = ({ nodes, edges, indexBase }: Graph) => ({
  n: nodes.size,
  indexBase,
  edges: [...edges.values()].map(({ u, v }) => [u + indexBase, v + indexBase]),
});

describe("parent-list importer (D54)", () => {
  it("reads the short form p[2..n] as 1-based, the root being node 1", () => {
    const { graph, warnings } = parseParentList("1 1 2 2");
    expect(tree(graph)).toEqual({
      n: 5,
      indexBase: 1,
      edges: [
        [1, 2],
        [1, 3],
        [2, 4],
        [2, 5],
      ],
    });
    expect(graph.directed).toBe(false);
    expect(graph.weighted).toBe(false);
    expect(warnings).toEqual([]);
  });

  it("reads the short form p[1..n-1] as 0-based when a 0 appears", () => {
    expect(tree(parseParentList("4\n0 0 1").graph)).toEqual({
      n: 4,
      indexBase: 0,
      edges: [
        [0, 1],
        [0, 2],
        [1, 3],
      ],
    });
  });

  it("reads one value per node as root-marked: -1 is 0-based, 0 is 1-based", () => {
    expect(tree(parseParentList("-1 0 0 1").graph)).toEqual({
      n: 4,
      indexBase: 0,
      edges: [
        [0, 1],
        [0, 2],
        [1, 3],
      ],
    });
    // The root need not be the first node.
    expect(tree(parseParentList("3\n2 0 2").graph)).toEqual({
      n: 3,
      indexBase: 1,
      edges: [
        [2, 1],
        [2, 3],
      ],
    });
  });

  it("lets the node count decide the form, and reads values over several lines", () => {
    // 3 values for 3 nodes: root-marked, though a 0 also fits the 0-based short form.
    expect(tree(parseParentList("3\n0 1 1").graph).n).toBe(3);
    // 3 values for 4 nodes: the short form.
    expect(tree(parseParentList("4\n0 1 1").graph).n).toBe(4);
    expect(tree(parseParentList("# t\n\n6\n1 1 2\n// x\n2 3").graph).n).toBe(6);
  });

  it("reads a lone first value as a value, not a count, when the rest does not fit it", () => {
    // "3" then 4 values: no count fits, so 5 values of the short form, 6 nodes.
    expect(tree(parseParentList("3\n1 1 1 1").graph).edges[0]).toEqual([3, 2]);
    // A single line is never a count.
    expect(tree(parseParentList("1").graph).n).toBe(2);
  });

  it("warns when a 0 without -1 fits both readings, and keeps the root-marked one", () => {
    const { graph, warnings } = parseParentList("0 1 1");
    expect(tree(graph).n).toBe(3);
    expect(warnings).toEqual([
      {
        msg: "importers.parentList.warning.readAsMarked",
        args: { n: 3, other: 4 },
        target: { line: 1 },
      },
    ]);
  });

  it("takes the 0-based short form, without a warning, when root-marked is not a tree", () => {
    // Two 0s cannot both be the root.
    const { graph, warnings } = parseParentList("0 0 1");
    expect(tree(graph)).toEqual({
      n: 4,
      indexBase: 0,
      edges: [
        [0, 1],
        [0, 2],
        [1, 3],
      ],
    });
    expect(warnings).toEqual([]);
  });

  it("reads a single node", () => {
    expect(tree(parseParentList("-1").graph)).toEqual({
      n: 1,
      indexBase: 0,
      edges: [],
    });
    expect(tree(parseParentList("1\n0").graph)).toEqual({
      n: 1,
      indexBase: 1,
      edges: [],
    });
  });

  it("rejects input that gives no tree, naming the line", () => {
    expect(failure("")).toEqual({
      msg: "importers.error.empty",
      line: undefined,
    });
    expect(failure("1 1\n2 x")).toEqual({
      msg: "importers.parentList.error.notANumber",
      args: { token: "x" },
      line: 2,
    });
    expect(failure("1 1.5")).toMatchObject({
      msg: "importers.parentList.error.notWhole",
      line: 1,
    });
    expect(failure("1\n1 2\n9")).toEqual({
      msg: "importers.parentList.error.outOfRange",
      args: { value: 9, first: 1, last: 5 },
      line: 3,
    });
    expect(failure("-1 0\n-1")).toEqual({
      msg: "importers.parentList.error.twoRoots",
      args: { marker: -1 },
      line: 2,
    });
    expect(failure("3\n1 2 3")).toEqual({
      msg: "importers.parentList.error.noRoot",
      line: 2,
    });
    // 3 → 4 → 5 → 3 never reaches the root.
    expect(failure("1\n4\n5\n3")).toEqual({
      msg: "importers.parentList.error.cycle",
      args: { node: 3 },
      line: 2,
    });
  });

  it("rejects more nodes than the limit, at the value that crosses it", () => {
    const values = Array<string>(MAX_NODES).fill("1");
    expect(failure(values.join("\n"))).toEqual({
      msg: "textCp.error.tooManyNodes",
      args: { count: MAX_NODES + 1, max: MAX_NODES },
      line: MAX_NODES,
    });
    expect(tree(parseParentList(values.slice(1).join(" ")).graph).n).toBe(
      MAX_NODES,
    );
  });

  it("every message exists in en.json and gets the arguments it uses", () => {
    const { error, warning } = en.importers.parentList;
    const messages = new Map<string, string>([
      ...Object.entries(error).map(([code, text]): [string, string] => [
        `importers.parentList.error.${code}`,
        text,
      ]),
      ...Object.entries(warning).map(([code, text]): [string, string] => [
        `importers.parentList.warning.${code}`,
        text,
      ]),
    ]);
    const seen = [
      failure("1 x"),
      failure("1 1.5"),
      failure("1 9"),
      failure("-1 -1"),
      failure("3\n1 2 3"),
      failure("2 3 1"),
      ...parseParentList("0 1 1").warnings,
    ];
    for (const { msg, args } of seen) {
      const text = messages.get(msg);
      if (text === undefined) throw new Error(`${msg} is not in en.json`);
      for (const [, name] of text.matchAll(/\{\{(\w+)\}\}/g)) {
        expect(Object.keys(args ?? {}), msg).toContain(name);
      }
    }
    expect(new Set(seen.map(({ msg }) => msg)).size).toBe(messages.size);
  });
});
