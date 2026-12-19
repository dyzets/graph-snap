import type { Graph } from "../core/graph.ts";
import {
  type Detection,
  type DetectionOverrides,
  type Diagnostic,
  type HeaderStyle,
  parseCpText,
  serializeCpText,
} from "../core/text-cp/index.ts";

/** What the text box shows: the text, how it is read, and its marked lines. */
export interface TextView {
  readonly text: string;
  readonly overrides: DetectionOverrides;
  readonly detection: Detection;
  readonly diagnostics: readonly Diagnostic[];
}

export interface ReadText {
  readonly view: TextView;
  /** Undefined when the text is over the size limit (D32). */
  readonly graph: Graph | undefined;
}

export function readText(
  text: string,
  overrides: DetectionOverrides,
  directed: boolean,
): ReadText {
  const { graph, detection, diagnostics } = parseCpText(text, {
    directed,
    overrides,
  });
  return { view: { text, overrides, detection, diagnostics }, graph };
}

/** The text to start from when the names of the nodes move into it (D64). */
export const namedText = (graph: Graph, previous: TextView): string =>
  serializeCpText(graph, headerInUse(previous), true).text;

/** The header style to keep when the text is written again (D14). */
function headerInUse({ text, detection }: TextView): HeaderStyle {
  // A graph created from an empty canvas uses `n m`.
  return text.trim() === "" ? "n-m" : detection.header;
}

/**
 * Writes the text for a graph changed outside the text box. The overrides are brought in
 * line with the graph, so the next keystroke reads the same graph back (D33, D34).
 */
export function writeText(
  graph: Graph,
  previous: TextView,
  overrides: DetectionOverrides,
  named: boolean,
): TextView {
  const { text, header } = serializeCpText(graph, headerInUse(previous), named);
  const holdWeighted =
    overrides.weighted !== undefined ||
    // No text without edges can show that the graph is weighted (D32).
    (graph.weighted && graph.edges.size === 0);

  // Names can all be numbers, or be few, so the text alone may not show that they are
  // names. Where it does, the next text is free to have numbers (D64).
  const holdNames =
    named &&
    (overrides.names === true || parseCpText(text).detection.names !== true);

  return readText(
    text,
    {
      indexBase: graph.indexBase,
      ...(holdWeighted ? { weighted: graph.weighted } : {}),
      ...(overrides.header === undefined ? {} : { header }),
      ...(holdNames ? { names: true } : {}),
    },
    graph.directed,
  ).view;
}
