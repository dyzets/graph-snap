import type {
  EdgeId,
  Graph,
  GraphEdge,
  GraphNode,
  NodeId,
} from "../core/graph.ts";
import { MAX_NODES } from "../core/limits.ts";
import { parseNumber } from "../core/text-cp/index.ts";
import { ImportError } from "./import-error.ts";
import { readText } from "./read-text.ts";
import type { GraphImporter, ImportResult, ImportWarning } from "./types.ts";

/** One parent as written, with the line it is on (counted from 1). */
interface Value {
  readonly value: number;
  readonly line: number;
}

/**
 * How the values are read (D54). "marked": one value per node, the root's being the
 * marker. "short": one value per node but the root, which is the first node.
 */
interface Reading {
  readonly form: "marked" | "short";
  readonly indexBase: 0 | 1;
}

const MAX_TOKEN_SHOWN = 20;

const error = (code: string, line: number, args?: ImportWarning["args"]) =>
  new ImportError(
    {
      msg: `importers.parentList.error.${code}`,
      ...(args === undefined ? {} : { args }),
    },
    line,
  );

/** Every number of the text by line; blank lines and comments are dropped, as in CP text. */
function readValues(text: string): Value[][] {
  const lines: Value[][] = [];
  for (const [index, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const line = index + 1;
    const content = raw.trim();
    if (content === "" || content.startsWith("#") || content.startsWith("//")) {
      continue;
    }
    lines.push(
      content.split(/\s+/).map((token) => {
        const value = parseNumber(token);
        if (value === undefined) {
          const shown =
            token.length > MAX_TOKEN_SHOWN
              ? `${token.slice(0, MAX_TOKEN_SHOWN)}…`
              : token;
          throw error("notANumber", line, { token: shown });
        }
        if (!Number.isInteger(value)) throw error("notWhole", line, { value });
        return { value, line };
      }),
    );
  }
  return lines;
}

/** The first line is the node count when it holds one value and the rest fits it. */
function splitHeader(lines: readonly Value[][]): {
  n: number | undefined;
  values: readonly Value[];
} {
  const [first, ...rest] = lines;
  const values = rest.flat();
  const n = first?.length === 1 ? first[0]?.value : undefined;
  if (
    n !== undefined &&
    n >= 1 &&
    rest.length > 0 &&
    (values.length === n || values.length === n - 1)
  ) {
    return { n, values };
  }
  return { n: undefined, values: lines.flat() };
}

const has = (values: readonly Value[], wanted: number) =>
  values.some(({ value }) => value === wanted);

/**
 * The parent of every node (the root's is undefined) for one reading, or the
 * ImportError that reading meets.
 */
function parentsOf(
  values: readonly Value[],
  { form, indexBase }: Reading,
): (NodeId | undefined)[] | ImportError {
  const n = form === "marked" ? values.length : values.length + 1;
  if (n > MAX_NODES) {
    return new ImportError(
      { msg: "textCp.error.tooManyNodes", args: { count: n, max: MAX_NODES } },
      // The value that makes the node count cross the limit.
      values[form === "marked" ? MAX_NODES : MAX_NODES - 1]?.line,
    );
  }
  const marker = indexBase === 0 ? -1 : 0;
  const parents: (NodeId | undefined)[] = form === "short" ? [undefined] : [];
  let root: Value | undefined;

  for (const entry of values) {
    if (form === "marked" && entry.value === marker) {
      if (root !== undefined) {
        return error("twoRoots", entry.line, { marker });
      }
      root = entry;
      parents.push(undefined);
      continue;
    }
    const parent = entry.value - indexBase;
    if (parent < 0 || parent >= n) {
      return error("outOfRange", entry.line, {
        value: entry.value,
        first: indexBase,
        last: n - 1 + indexBase,
      });
    }
    parents.push(parent);
  }
  if (form === "marked" && root === undefined) {
    return error("noRoot", values[0]?.line ?? 1);
  }

  const cycle = findCycle(parents);
  if (cycle !== undefined) {
    // The short form has no value for the root, which is never on a cycle.
    const at = values[form === "short" ? cycle - 1 : cycle];
    return error("cycle", at?.line ?? 1, { node: cycle + indexBase });
  }
  return parents;
}

/** A node whose parents lead back to it, or undefined when they all reach the root. */
function findCycle(
  parents: readonly (NodeId | undefined)[],
): NodeId | undefined {
  // 0: not seen; 1: on the walk being followed; 2: known to reach the root.
  const state = new Uint8Array(parents.length);
  for (let start = 0; start < parents.length; start++) {
    const walk: NodeId[] = [];
    let node: NodeId | undefined = start;
    while (node !== undefined && state[node] === 0) {
      state[node] = 1;
      walk.push(node);
      node = parents[node];
    }
    if (node !== undefined && state[node] === 1) return node;
    for (const seen of walk) state[seen] = 2;
  }
  return undefined;
}

function treeOf(
  parents: readonly (NodeId | undefined)[],
  indexBase: 0 | 1,
): Graph {
  const nodes = new Map<NodeId, GraphNode>();
  const edges = new Map<EdgeId, GraphEdge>();
  parents.forEach((parent, child) => {
    nodes.set(child, { id: child });
    if (parent !== undefined) {
      const id = edges.size;
      edges.set(id, { id, u: parent, v: child });
    }
  });
  return {
    directed: false,
    weighted: false,
    indexBase,
    nodes,
    edges,
    nextEdgeId: edges.size,
  };
}

/** Reads a parent list by the rules of D54. Throws ImportError when it gives no tree. */
export function parseParentList(text: string): ImportResult {
  const { n, values } = splitHeader(readValues(text));
  // A header is only read when values follow it, so no values means no input at all.
  const first = values[0];
  if (first === undefined)
    throw new ImportError({ msg: "importers.error.empty" });

  const finish = (
    reading: Reading,
    warnings: readonly ImportWarning[] = [],
  ): ImportResult => {
    const parents = parentsOf(values, reading);
    if (parents instanceof ImportError) throw parents;
    return { graph: treeOf(parents, reading.indexBase), warnings };
  };

  if (n !== undefined) {
    if (values.length === n) {
      return finish({ form: "marked", indexBase: has(values, -1) ? 0 : 1 });
    }
    return finish({ form: "short", indexBase: has(values, 0) ? 0 : 1 });
  }

  if (has(values, -1)) return finish({ form: "marked", indexBase: 0 });
  if (!has(values, 0)) return finish({ form: "short", indexBase: 1 });

  // A 0 without -1 fits both the root-marked 1-based form and the short 0-based one.
  const marked = parentsOf(values, { form: "marked", indexBase: 1 });
  const short = parentsOf(values, { form: "short", indexBase: 0 });
  if (marked instanceof ImportError) {
    return finish({ form: "short", indexBase: 0 });
  }
  const warnings: ImportWarning[] =
    short instanceof ImportError
      ? []
      : [
          {
            msg: "importers.parentList.warning.readAsMarked",
            args: { n: values.length, other: values.length + 1 },
            target: { line: first.line },
          },
        ];
  return { graph: treeOf(marked, 1), warnings };
}

/** A tree given by the parent of every node (D27, D54). */
export const parentListImporter: GraphImporter = {
  id: "parent-list",
  name: "importers.parentList.name",
  accepts: ["text", "file"],

  async import(input, signal) {
    return parseParentList(await readText(input, signal));
  },
};
