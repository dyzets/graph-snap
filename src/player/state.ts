import type { AlgoResult, EdgeKind, StepEvent } from "../algorithms/types.ts";
import type { EdgeId, NodeId } from "../core/graph.ts";
import type { I18nKey, I18nMessage } from "../core/i18n-key.ts";
import { showNumber } from "../core/show-number.ts";

/** What the canvas and the side panel show at one moment of a run (spec 4.4). */
export interface PlayerState {
  // Temporary: cleared when the next step starts (D25).
  /** Index into the pseudocode. */
  readonly line: number | undefined;
  readonly examinedNodes: ReadonlySet<NodeId>;
  readonly examinedEdges: ReadonlySet<EdgeId>;

  // Kept until the end.
  readonly description: I18nMessage | undefined;
  readonly visited: ReadonlySet<NodeId>;
  readonly finished: ReadonlySet<NodeId>;
  /** The latest decision counts: an edge is never both selected and rejected. */
  readonly edges: ReadonlyMap<EdgeId, "selected" | "rejected">;
  readonly edgeKinds: ReadonlyMap<EdgeId, EdgeKind>;
  readonly groups: ReadonlyMap<NodeId, number>;
  readonly labels: ReadonlyMap<NodeId, string>;
  /** Queue, stack or heap, by name. */
  readonly structures: ReadonlyMap<I18nKey, readonly string[]>;
  /** dist[], low[] and the like, by name; values by NodeId. */
  readonly tables: ReadonlyMap<I18nKey, readonly (string | number | null)[]>;
}

const NONE: ReadonlySet<number> = new Set();

export const INITIAL_STATE: PlayerState = {
  line: undefined,
  examinedNodes: NONE,
  examinedEdges: NONE,
  description: undefined,
  visited: NONE,
  finished: NONE,
  edges: new Map(),
  edgeKinds: new Map(),
  groups: new Map(),
  labels: new Map(),
  structures: new Map(),
  tables: new Map(),
};

/** The final picture of a run that was too long to keep its steps (spec 4.4). */
export function stateOfResult({
  path,
  cycle,
  treeEdges = [],
  dist = [],
  order = [],
  groups = [],
  bridges = [],
  cutVertices = [],
}: AlgoResult): PlayerState {
  return {
    ...INITIAL_STATE,
    edges: new Map(
      [...(path ?? cycle ?? treeEdges), ...bridges].map((e) => [e, "selected"]),
    ),
    labels: new Map([
      ...dist.flatMap((d, v): [NodeId, string][] =>
        d === null ? [] : [[v, showNumber(d)]],
      ),
      ...order.map((v, i): [NodeId, string] => [v, String(i + 1)]),
    ]),
    // Nodes show their component once they are finished; cut vertices are the finished
    // ones of their algorithm (D80).
    finished: new Set([...groups.keys(), ...cutVertices]),
    groups: new Map(groups.entries()),
  };
}

/** The state after one more event. Never changes the state it is given. */
export function reduce(state: PlayerState, event: StepEvent): PlayerState {
  switch (event.t) {
    case "step":
      return {
        ...state,
        line: undefined,
        examinedNodes: NONE,
        examinedEdges: NONE,
        description:
          event.args === undefined
            ? { msg: event.msg }
            : { msg: event.msg, args: event.args },
      };
    case "line":
      return { ...state, line: event.n };
    case "visit":
      return {
        ...state,
        examinedNodes: withItem(state.examinedNodes, event.v),
        visited: withItem(state.visited, event.v),
      };
    case "finish":
      return { ...state, finished: withItem(state.finished, event.v) };
    case "examine":
    case "relax":
      return {
        ...state,
        examinedEdges: withItem(state.examinedEdges, event.e),
      };
    case "select":
      return { ...state, edges: withEntry(state.edges, event.e, "selected") };
    case "reject":
      return { ...state, edges: withEntry(state.edges, event.e, "rejected") };
    case "edgeKind":
      return {
        ...state,
        edgeKinds: withEntry(state.edgeKinds, event.e, event.kind),
      };
    case "setLabel":
      return { ...state, labels: withEntry(state.labels, event.v, event.text) };
    case "group":
      return {
        ...state,
        groups: withEntry(state.groups, event.v, event.group),
      };
    case "ds":
      return {
        ...state,
        structures: withEntry(state.structures, event.name, event.items),
      };
    case "table":
      return {
        ...state,
        tables: withEntry(state.tables, event.name, event.values),
      };
  }
}

// Both give back the same object when nothing changes, so that long runs copy little and
// components that show an unchanged part do not render again.

function withItem<T>(set: ReadonlySet<T>, item: T): ReadonlySet<T> {
  return set.has(item) ? set : new Set(set).add(item);
}

function withEntry<K, V>(
  map: ReadonlyMap<K, V>,
  key: K,
  value: V,
): ReadonlyMap<K, V> {
  return map.get(key) === value ? map : new Map(map).set(key, value);
}
