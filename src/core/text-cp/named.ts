import type { EdgeId, GraphEdge, GraphNode, NodeId } from "../graph.ts";
import { MAX_EDGES, MAX_NODES } from "../limits.ts";
import { freeNumber, isTooLong } from "../node-name.ts";
import type { Detection, Header, HeaderStyle } from "./detect.ts";
import {
  type Diagnostic,
  parseNumber,
  type RawLine,
  shortToken,
  textCpError,
  tooManyNodes,
} from "./lines.ts";
import type { ParseOptions, ParseResult } from "./parse.ts";

// Text whose nodes are names, such as "Hanoi Hue 5" (D64).

const isNumber = (token: string): boolean => parseNumber(token) !== undefined;

const nodeTokens = ({ tokens }: RawLine): readonly string[] =>
  tokens.slice(0, 2);

/** A node or edge line in which some node is no number. */
const isNamedLine = (raw: RawLine): boolean =>
  raw.tokens.length <= 3 &&
  (raw.tokens[2] === undefined || isNumber(raw.tokens[2])) &&
  !nodeTokens(raw).every(isNumber);

/**
 * Names only when most lines have one, so that a typo in a text of numbers stays an error
 * of its line. A first line that can be a header says nothing either way, and after one a
 * single word is more likely a typo than a node.
 */
export function detectNames(lines: readonly RawLine[]): boolean {
  const named = lines.filter(isNamedLine);
  if (named.length === 0) return false;
  const header = detectHeader(lines) === "none" ? 0 : 1;
  if (header === 1 && named.every(({ tokens }) => tokens.length === 1)) {
    return false;
  }
  return named.length > lines.length - header - named.length;
}

function readHeader(
  first: RawLine | undefined,
  style: HeaderStyle,
): Header | undefined {
  if (first === undefined) return undefined;
  const numbers = first.tokens.map(parseNumber);
  if (!numbers.every((x) => x !== undefined && Number.isInteger(x) && x >= 0)) {
    return undefined;
  }
  const { line } = first;
  const [n = 0, m = 0] = numbers;
  if (style === "n-m" && numbers.length === 2) return { line, n, edges: m };
  if (style === "n" && numbers.length === 1 && n >= 1) {
    return { line, n, edges: n - 1 };
  }
  return undefined;
}

/**
 * As for numbers, with "the names are at most n" for "the numbers fit n" (spec 3.1). When
 * every name is a number too, the first line may be an edge, so the counts must be exact.
 */
function detectHeader(lines: readonly RawLine[]): HeaderStyle {
  const [first, ...rest] = lines;
  const style = first?.tokens.length === 1 ? "n" : "n-m";
  const header = readHeader(first, style);
  if (header === undefined) return "none";
  const names = new Set(rest.flatMap(nodeTokens));
  const edges = rest.filter(({ tokens }) => tokens.length > 1).length;
  const fits = [...names].every(isNumber)
    ? edges === header.edges
    : edges <= header.edges;
  return fits && names.size <= header.n ? style : "none";
}

/** Nodes are numbered in the order in which their names first appear. */
export function parseNamed(
  lines: readonly RawLine[],
  { directed = false, overrides = {} }: ParseOptions,
): ParseResult {
  const style = overrides.header ?? detectHeader(lines);
  const header = readHeader(lines[0], style);
  const body = style === "none" ? lines : lines.slice(1);
  const columns = (count: number) =>
    body.filter(({ tokens }) => tokens.length === count).length;
  const three = columns(3);
  const weighted = overrides.weighted ?? (three > 0 && three >= columns(2));
  const indexBase = overrides.indexBase ?? 1;
  const detection: Detection = {
    header: style,
    indexBase,
    weighted,
    names: true,
  };

  const diagnostics: Diagnostic[] = [];
  const finish = (graph: ParseResult["graph"]): ParseResult => ({
    graph,
    detection,
    diagnostics: diagnostics.sort((a, b) => a.line - b.line),
  });
  const [first] = lines;
  if (first !== undefined && header === undefined && style !== "none") {
    diagnostics.push(textCpError(first.line, "notAHeader"));
  }
  if (header !== undefined && header.n > MAX_NODES) {
    diagnostics.push(tooManyNodes(header.line, header.n));
    return finish(undefined);
  }

  const ids = new Map<string, NodeId>();
  const edges = new Map<EdgeId, GraphEdge>();
  for (const raw of body) {
    const added = new Set(nodeTokens(raw).filter((name) => !ids.has(name)));
    const error = checkLine(
      raw,
      weighted,
      header,
      edges.size,
      ids.size + added.size,
    );
    if (error !== undefined) {
      diagnostics.push(error);
      continue;
    }
    if (ids.size + added.size > MAX_NODES) {
      diagnostics.push(tooManyNodes(raw.line, ids.size + added.size));
      return finish(undefined);
    }
    for (const name of added) ids.set(name, ids.size);
    const [u, v] = nodeTokens(raw).map((name) => ids.get(name));
    if (u === undefined || v === undefined) continue;
    if (edges.size === MAX_EDGES) {
      diagnostics.push(
        textCpError(raw.line, "tooManyEdges", { max: MAX_EDGES }),
      );
      return finish(undefined);
    }
    const w = raw.tokens[2] === undefined ? undefined : +raw.tokens[2] + 0;
    edges.set(edges.size, {
      id: edges.size,
      u,
      v,
      ...(w === undefined ? {} : { w }),
    });
  }
  if (header !== undefined && edges.size < header.edges) {
    diagnostics.push({
      line: header.line,
      severity: "warning",
      msg: "textCp.warning.missingEdges",
      args: { expected: header.edges, actual: edges.size },
    });
  }

  const names = new Set(ids.keys());
  // Nodes that the header promises and no line names yet.
  while (names.size < (header?.n ?? 0)) {
    names.add(freeNumber(names, names.size + indexBase));
  }
  const nodes = new Map<NodeId, GraphNode>(
    [...names].map((label, id) => [id, { id, label }]),
  );
  return finish({
    directed,
    weighted,
    indexBase,
    nodes,
    edges,
    nextEdgeId: edges.size,
  });
}

/** `count`: how many nodes there are with this line. */
function checkLine(
  raw: RawLine,
  weighted: boolean,
  header: Header | undefined,
  edgeCount: number,
  count: number,
): Diagnostic | undefined {
  const { line, tokens } = raw;
  const actual = tokens.length;
  if (actual > 3) return textCpError(line, "tooManyParts", { actual });
  const [, , w] = tokens;
  if (w !== undefined && !isNumber(w)) {
    return textCpError(line, "notANumber", { token: shortToken(w) });
  }
  const expected = weighted ? 3 : 2;
  if (actual !== 1 && actual !== expected) {
    return textCpError(line, "wrongParts", { expected, actual });
  }
  const long = nodeTokens(raw).find(isTooLong);
  if (long !== undefined) {
    return textCpError(line, "nameTooLong", { name: shortToken(long) });
  }
  if (header !== undefined && count > header.n) {
    return textCpError(line, "tooManyNames", { n: header.n });
  }
  if (actual !== 1 && header !== undefined && edgeCount >= header.edges) {
    return textCpError(line, "extraEdge", { expected: header.edges });
  }
  return undefined;
}
