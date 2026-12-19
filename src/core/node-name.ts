import type { Graph, NodeId } from "./graph.ts";
import { nodeLabel } from "./node-label.ts";

/** Long enough for "Ho Chi Minh City", and still drawn in one line (D64). */
export const MAX_NAME_LENGTH = 16;

const segmenter = new Intl.Segmenter();

/** Characters as a reader counts them, not UTF-16 units: an emoji or "é" is one. */
export const characters = (text: string): string[] =>
  Array.from(segmenter.segment(text), ({ segment }) => segment);

export const isTooLong = (name: string): boolean =>
  name.length > MAX_NAME_LENGTH && characters(name).length > MAX_NAME_LENGTH;

/** The first free number from `start`, as a name. */
export function freeNumber(used: ReadonlySet<string>, start: number): string {
  let number = start;
  while (used.has(String(number))) number++;
  return String(number);
}

/** `name` as one word that can stand anywhere in the text box and is not in use yet. */
export function usableName(name: string, used: ReadonlySet<string>): string {
  const word = name.trim().replace(/\s+/g, "_");
  // At the start of a line these would make it a comment.
  const safe = /^(#|\/\/)/.test(word) ? `_${word}` : word;
  const cut = (length: number) => characters(safe).slice(0, length).join("");
  let result = cut(MAX_NAME_LENGTH);
  for (let i = 2; used.has(result); i++) {
    const end = `_${String(i)}`;
    result = cut(MAX_NAME_LENGTH - end.length) + end;
  }
  return result;
}

/** The names already taken by the nodes of a graph, `except` one of them. */
export const namesInUse = (graph: Graph, except?: NodeId): Set<string> =>
  new Set(
    [...graph.nodes.values()]
      .filter(({ id }) => id !== except)
      .map((node) => nodeLabel(graph, node)),
  );

/** One name per node, in order, for a text that names its nodes. */
export function nodeNames(graph: Graph): string[] {
  const used = new Set<string>();
  return [...graph.nodes.values()].map((node) => {
    const name =
      usableName(nodeLabel(graph, node), used) ||
      freeNumber(used, node.id + graph.indexBase);
    used.add(name);
    return name;
  });
}

/**
 * A graph from a link or a file says only by its labels that its nodes have names: every
 * node has one, and each could stand in the text as it is.
 */
export function isNamed({ nodes }: Graph): boolean {
  const used = new Set<string>();
  for (const { label } of nodes.values()) {
    if (label === undefined || used.has(label)) return false;
    if (label === "" || /\s/.test(label) || isTooLong(label)) return false;
    used.add(label);
  }
  return used.size > 0;
}
