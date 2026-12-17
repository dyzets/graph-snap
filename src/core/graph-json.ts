import type {
  EdgeId,
  EditorState,
  GraphEdge,
  GraphNode,
  NodeId,
  NodePos,
} from "./graph.ts";
import type { I18nMessage } from "./i18n-key.ts";

// The persisted form shared by links, localStorage and JSON files (spec 6.2). Changing it
// means a new `v` and a migrate function in share/; old links must keep opening.

export type EdgeJSON =
  | readonly [u: number, v: number, w: number | null]
  | readonly [u: number, v: number, w: number | null, color: string];

export type PosJSON = readonly [x: number, y: number, pinned: 0 | 1];

export interface GraphJSON {
  readonly v: 1;
  readonly directed: boolean;
  readonly weighted: boolean;
  readonly indexBase: 0 | 1;
  readonly n: number;
  readonly edges: readonly EdgeJSON[];
  readonly pos?: readonly (PosJSON | null)[];
  readonly labels?: readonly (string | null)[];
  readonly colors?: readonly (string | null)[];
}

// Links are untrusted and `n` is only a number: without a limit a tiny link could ask for
// a billion nodes and freeze the tab (D31).
export const MAX_NODES = 2_000;
export const MAX_EDGES = 10_000;

// Colors end up in SVG attributes, where url(...) could cause an outside request (D31).
const COLOR = /^#[0-9a-f]{6}$/i;

export function encodeGraphJSON({ graph, layout }: EditorState): GraphJSON {
  const nodes = [...graph.nodes.values()];
  const pos = nodes.map(({ id }): PosJSON | null => {
    const p = layout.get(id);
    return p === undefined ? null : [p.x, p.y, p.pinned ? 1 : 0];
  });
  const labels = nodes.map((node) => node.label ?? null);
  const colors = nodes.map((node) => node.color ?? null);
  const edges = [...graph.edges.values()].map(
    ({ u, v, w = null, color }): EdgeJSON =>
      color === undefined ? [u, v, w] : [u, v, w, color],
  );
  const hasValue = (entry: unknown): boolean => entry !== null;

  return {
    v: 1,
    directed: graph.directed,
    weighted: graph.weighted,
    indexBase: graph.indexBase,
    n: nodes.length,
    edges,
    ...(pos.some(hasValue) ? { pos } : {}),
    ...(labels.some(hasValue) ? { labels } : {}),
    ...(colors.some(hasValue) ? { colors } : {}),
  };
}

export type DecodeResult =
  | { readonly ok: true; readonly state: EditorState }
  | { readonly ok: false; readonly error: I18nMessage };

/** Carries the reason from a nested check out to decodeGraphJSON; never leaves this file. */
class Rejection extends Error {
  readonly reason: I18nMessage;
  constructor(code: string, args?: I18nMessage["args"]) {
    super(code);
    const msg = `graphJson.error.${code}`;
    this.reason = args === undefined ? { msg } : { msg, args };
  }
}

const isRecord = (x: unknown): x is Readonly<Record<string, unknown>> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const isList = (x: unknown): x is readonly unknown[] => Array.isArray(x);
const isFiniteNumber = (x: unknown): x is number => Number.isFinite(x);

/**
 * Reads parsed JSON from an untrusted source. Never throws: bad data gives a reason to show
 * to the user, and an accepted graph always passes validateGraph.
 */
export function decodeGraphJSON(value: unknown): DecodeResult {
  try {
    return { ok: true, state: decode(value) };
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.reason };
    throw error;
  }
}

function decode(value: unknown): EditorState {
  if (!isRecord(value)) throw new Rejection("notAnObject");
  // Checked first: the other fields may mean something else in another version.
  if (typeof value["v"] !== "number") {
    throw new Rejection("badField", { field: "v" });
  }
  if (value["v"] !== 1) {
    throw new Rejection("unsupportedVersion", { version: value["v"] });
  }

  const directed = readBoolean(value, "directed");
  const weighted = readBoolean(value, "weighted");
  const indexBase = value["indexBase"];
  if (indexBase !== 0 && indexBase !== 1) {
    throw new Rejection("badField", { field: "indexBase" });
  }
  const n = value["n"];
  if (!isFiniteNumber(n) || !Number.isInteger(n) || n < 0) {
    throw new Rejection("badField", { field: "n" });
  }
  if (n > MAX_NODES) {
    throw new Rejection("tooManyNodes", { count: n, max: MAX_NODES });
  }

  const edges = readEdges(value["edges"], n, weighted);
  const labels = readPerNode(value, "labels", n, readLabel);
  const colors = readPerNode(value, "colors", n, readColor);
  const layout = readPerNode(value, "pos", n, readPos);

  const nodes = new Map<NodeId, GraphNode>();
  for (let id = 0; id < n; id++) {
    const label = labels.get(id);
    const color = colors.get(id);
    nodes.set(id, {
      id,
      ...(label === undefined ? {} : { label }),
      ...(color === undefined ? {} : { color }),
    });
  }

  return {
    graph: {
      directed,
      weighted,
      indexBase,
      nodes,
      edges,
      nextEdgeId: edges.size,
    },
    layout,
  };
}

function readBoolean(
  json: Readonly<Record<string, unknown>>,
  field: string,
): boolean {
  const x = json[field];
  if (typeof x !== "boolean") throw new Rejection("badField", { field });
  return x;
}

function readEdges(
  list: unknown,
  n: number,
  weighted: boolean,
): Map<EdgeId, GraphEdge> {
  if (!isList(list)) throw new Rejection("badField", { field: "edges" });
  if (list.length > MAX_EDGES) {
    throw new Rejection("tooManyEdges", { count: list.length, max: MAX_EDGES });
  }
  const edges = new Map<EdgeId, GraphEdge>();
  for (const [id, entry] of list.entries()) {
    edges.set(id, readEdge(entry, id, n, weighted));
  }
  return edges;
}

function readEdge(
  entry: unknown,
  id: EdgeId,
  n: number,
  weighted: boolean,
): GraphEdge {
  const position = id + 1;
  const bad = () => new Rejection("badEntry", { field: "edges", position });

  if (!isList(entry) || entry.length < 3 || entry.length > 4) throw bad();
  const [u, v, w] = entry;
  if (!isFiniteNumber(u) || !isFiniteNumber(v)) throw bad();
  if (!Number.isInteger(u) || !Number.isInteger(v)) throw bad();
  if (u < 0 || u >= n || v < 0 || v >= n) {
    throw new Rejection("nodeOutOfRange", { position });
  }
  // A number such as 1e999 is valid JSON but parses to Infinity.
  if (w !== null && !isFiniteNumber(w)) throw bad();
  if (w === null && weighted)
    throw new Rejection("missingWeight", { position });

  return {
    id,
    u,
    v,
    ...(w === null ? {} : { w }),
    ...(entry.length === 4
      ? { color: readColor(entry[3], "edges", position) }
      : {}),
  };
}

type EntryReader<T> = (entry: unknown, field: string, position: number) => T;

/** Reads an optional array with one entry per node; null entries are left out. */
function readPerNode<T>(
  json: Readonly<Record<string, unknown>>,
  field: string,
  n: number,
  read: EntryReader<T>,
): Map<NodeId, T> {
  const result = new Map<NodeId, T>();
  const list = json[field];
  if (list === undefined) return result;
  if (!isList(list)) throw new Rejection("badField", { field });
  if (list.length !== n) {
    throw new Rejection("wrongLength", {
      field,
      expected: n,
      actual: list.length,
    });
  }
  for (const [id, entry] of list.entries()) {
    if (entry !== null) result.set(id, read(entry, field, id + 1));
  }
  return result;
}

function readLabel(entry: unknown, field: string, position: number): string {
  if (typeof entry !== "string") {
    throw new Rejection("badEntry", { field, position });
  }
  return entry;
}

function readColor(entry: unknown, field: string, position: number): string {
  if (typeof entry !== "string" || !COLOR.test(entry)) {
    throw new Rejection("badColor", { field, position });
  }
  return entry;
}

function readPos(entry: unknown, field: string, position: number): NodePos {
  const bad = () => new Rejection("badEntry", { field, position });
  if (!isList(entry) || entry.length !== 3) throw bad();
  const [x, y, pinned] = entry;
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) throw bad();
  if (pinned !== 0 && pinned !== 1) throw bad();
  return { x, y, pinned: pinned === 1 };
}
