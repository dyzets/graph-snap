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
): TextView {
  const { text, header } = serializeCpText(graph, headerInUse(previous));
  const holdWeighted =
    overrides.weighted !== undefined ||
    // No text without edges can show that the graph is weighted (D32).
    (graph.weighted && graph.edges.size === 0);

  return readText(
    text,
    {
      indexBase: graph.indexBase,
      ...(holdWeighted ? { weighted: graph.weighted } : {}),
      ...(overrides.header === undefined ? {} : { header }),
    },
    graph.directed,
  ).view;
}
