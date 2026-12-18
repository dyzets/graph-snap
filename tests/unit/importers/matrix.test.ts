import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import en from "../../../src/i18n/en.json" with { type: "json" };
import { ImportError } from "../../../src/importers/import-error.ts";
import {
  MAX_MATRIX_NODES,
  parseMatrix,
} from "../../../src/importers/matrix.ts";

const failure = (text: string) => {
  try {
    parseMatrix(text);
  } catch (error) {
    if (error instanceof ImportError) {
      return { ...error.reason, line: error.line };
    }
    throw error;
  }
  throw new Error(`no ImportError for ${text}`);
};

/** Labels as written (from 1): [u, v] or [u, v, w] per edge, in edge order. */
const shape = ({ nodes, edges, directed, weighted, indexBase }: Graph) => ({
  n: nodes.size,
  directed,
  weighted,
  indexBase,
  edges: [...edges.values()].map(({ u, v, w }) =>
    w === undefined ? [u + 1, v + 1] : [u + 1, v + 1, w],
  ),
});

describe("adjacency matrix importer (D27, D54)", () => {
  it("reads a symmetric 0/1 matrix as undirected and unweighted, numbered from 1", () => {
    const { graph, warnings } = parseMatrix("0 1 1\n1 0 1\n1 1 0");
    expect(shape(graph)).toEqual({
      n: 3,
      directed: false,
      weighted: false,
      indexBase: 1,
      edges: [
        [1, 2],
        [1, 3],
        [2, 3],
      ],
    });
    expect(warnings).toEqual([]);
  });

  it("reads a matrix that is not symmetric as directed, row by row", () => {
    expect(shape(parseMatrix("0 1 0\n0 0 1\n1 0 0").graph)).toEqual({
      n: 3,
      directed: true,
      weighted: false,
      indexBase: 1,
      edges: [
        [1, 2],
        [2, 3],
        [3, 1],
      ],
    });
  });

  it("keeps the cells as weights when any non-zero cell is not 1, negative and real ones too", () => {
    expect(shape(parseMatrix("0 2.5\n2.5 0").graph).edges).toEqual([
      [1, 2, 2.5],
    ]);
    expect(shape(parseMatrix("0 1\n-3 0").graph)).toMatchObject({
      directed: true,
      weighted: true,
      edges: [
        [1, 2, 1],
        [2, 1, -3],
      ],
    });
  });

  it("reads a non-zero diagonal cell as a self-loop", () => {
    expect(shape(parseMatrix("4 1\n1 0").graph)).toMatchObject({
      directed: false,
      weighted: true,
      edges: [
        [1, 1, 4],
        [1, 2, 1],
      ],
    });
    expect(shape(parseMatrix("1 1\n0 0").graph).edges).toEqual([
      [1, 1],
      [1, 2],
    ]);
  });

  it("gives nodes without edges for an all-zero matrix", () => {
    expect(shape(parseMatrix("0 0\n0 0").graph)).toEqual({
      n: 2,
      directed: false,
      weighted: false,
      indexBase: 1,
      edges: [],
    });
  });

  it("skips a first line holding only n when n rows follow", () => {
    expect(shape(parseMatrix("2\n0 7\n7 0").graph).edges).toEqual([[1, 2, 7]]);
    // A lone 1 is a 1×1 matrix, a self-loop, when no row follows it.
    expect(shape(parseMatrix("1").graph).edges).toEqual([[1, 1]]);
    expect(parseMatrix("1\n0").graph.nodes.size).toBe(1);
  });

  it("drops blank lines and comments, keeping line numbers for errors", () => {
    expect(parseMatrix("# g\n\n0 1\n// x\n1 0").graph.edges.size).toBe(1);
    expect(failure("# g\n\n0 1\n1 q")).toMatchObject({ line: 4 });
  });

  it("rejects text that is not a matrix, saying which line and why", () => {
    expect(failure("")).toEqual({
      msg: "importers.error.empty",
      line: undefined,
    });
    expect(failure("0 1\n1 zz")).toEqual({
      msg: "importers.matrix.error.notANumber",
      args: { token: "zz" },
      line: 2,
    });
    expect(failure("0 1 1\n1 0\n1 0 0")).toEqual({
      msg: "importers.matrix.error.notSquare",
      args: { row: 2, count: 2, rows: 3 },
      line: 2,
    });
    expect(failure("0 1 1\n1 0 0")).toEqual({
      msg: "importers.matrix.error.notSquare",
      args: { row: 1, count: 3, rows: 2 },
      line: 1,
    });
    expect(failure("3\n0 1\n1 0")).toEqual({
      msg: "importers.matrix.error.headerMismatch",
      args: { n: 3, rows: 2 },
      line: 1,
    });
  });

  it(`reads up to ${String(MAX_MATRIX_NODES)} nodes and no more`, () => {
    const rows = (n: number) =>
      Array.from({ length: n }, () => "1 ".repeat(n).trim()).join("\n");
    expect(parseMatrix(rows(MAX_MATRIX_NODES)).graph.nodes.size).toBe(
      MAX_MATRIX_NODES,
    );
    expect(failure(rows(MAX_MATRIX_NODES + 1))).toEqual({
      msg: "importers.matrix.error.tooLarge",
      args: { count: MAX_MATRIX_NODES + 1, max: MAX_MATRIX_NODES },
      line: MAX_MATRIX_NODES + 1,
    });
  });

  it("has an English text for every message it can give", () => {
    const messages: Record<string, unknown> = en.importers.matrix.error;
    for (const code of [
      "notANumber",
      "notSquare",
      "headerMismatch",
      "tooLarge",
    ]) {
      expect(messages[code]).toEqual(expect.any(String));
    }
    expect(en.importers.matrix.name).toEqual(expect.any(String));
  });
});
