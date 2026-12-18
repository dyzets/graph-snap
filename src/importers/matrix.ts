import type {
  EdgeId,
  Graph,
  GraphEdge,
  GraphNode,
  NodeId,
} from "../core/graph.ts";
import { parseNumber } from "../core/text-cp/index.ts";
import { ImportError } from "./import-error.ts";
import { readText } from "./read-text.ts";
import type { GraphImporter, ImportResult, ImportWarning } from "./types.ts";

/** One line of numbers as written, with its line number (counted from 1). */
interface Row {
  readonly cells: readonly number[];
  readonly line: number;
}

/** A matrix this large is no longer readable on screen (spec 3.1, 7.1). */
export const MAX_MATRIX_NODES = 50;

const MAX_TOKEN_SHOWN = 20;

const error = (code: string, line: number, args?: ImportWarning["args"]) =>
  new ImportError(
    {
      msg: `importers.matrix.error.${code}`,
      ...(args === undefined ? {} : { args }),
    },
    line,
  );

/** Every number of the text by line; blank lines and comments are dropped, as in CP text. */
function readRows(text: string): Row[] {
  const rows: Row[] = [];
  for (const [index, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const line = index + 1;
    const content = raw.trim();
    if (content === "" || content.startsWith("#") || content.startsWith("//")) {
      continue;
    }
    const cells = content.split(/\s+/).map((token) => {
      const value = parseNumber(token);
      if (value === undefined) {
        const shown =
          token.length > MAX_TOKEN_SHOWN
            ? `${token.slice(0, MAX_TOKEN_SHOWN)}…`
            : token;
        throw error("notANumber", line, { token: shown });
      }
      return value;
    });
    rows.push({ cells, line });
  }
  return rows;
}

/**
 * Drops a first line holding only n when n rows follow (D54). A lone number with any
 * other count of rows after it cannot start a square matrix either, so it is reported
 * as a header that does not match rather than as a short row.
 */
function dropHeader(rows: readonly Row[]): readonly Row[] {
  const [first, ...rest] = rows;
  if (first?.cells.length !== 1 || rest.length === 0) return rows;
  const n = first.cells[0];
  if (n === rest.length) return rest;
  if (rest.every(({ cells }) => cells.length === rest.length)) {
    throw error("headerMismatch", first.line, { n: n ?? 0, rows: rest.length });
  }
  return rows;
}

function isSymmetric(cells: readonly (readonly number[])[]): boolean {
  return cells.every((row, i) =>
    row.every((value, j) => value === cells[j]?.[i]),
  );
}

/** Reads an adjacency matrix by the rules of D27 and D54. Throws ImportError when it gives no graph. */
export function parseMatrix(text: string): ImportResult {
  const rows = dropHeader(readRows(text));
  const n = rows.length;
  if (n === 0) throw new ImportError({ msg: "importers.error.empty" });
  if (n > MAX_MATRIX_NODES) {
    throw error("tooLarge", rows[MAX_MATRIX_NODES]?.line ?? 1, {
      count: n,
      max: MAX_MATRIX_NODES,
    });
  }
  const short = rows.find(({ cells }) => cells.length !== n);
  if (short !== undefined) {
    throw error("notSquare", short.line, {
      row: rows.indexOf(short) + 1,
      count: short.cells.length,
      rows: n,
    });
  }

  const cells = rows.map((row) => row.cells);
  const directed = !isSymmetric(cells);
  const weighted = cells.some((row) =>
    row.some((value) => value !== 0 && value !== 1),
  );

  const nodes = new Map<NodeId, GraphNode>();
  for (let u = 0; u < n; u++) nodes.set(u, { id: u });
  // Row by row, so edge order follows the matrix; undirected keeps one cell of each pair.
  const edges = new Map<EdgeId, GraphEdge>();
  cells.forEach((row, u) => {
    row.forEach((w, v) => {
      if (w === 0 || (!directed && v < u)) return;
      const id = edges.size;
      edges.set(id, weighted ? { id, u, v, w } : { id, u, v });
    });
  });

  const graph: Graph = {
    directed,
    weighted,
    indexBase: 1,
    nodes,
    edges,
    nextEdgeId: edges.size,
  };
  return { graph, warnings: [] };
}

/** A graph given by its adjacency matrix (D27, D54), n ≤ 50. */
export const matrixImporter: GraphImporter = {
  id: "matrix",
  name: "importers.matrix.name",
  accepts: ["text", "file"],

  async import(input, signal) {
    return parseMatrix(await readText(input, signal));
  },
};
