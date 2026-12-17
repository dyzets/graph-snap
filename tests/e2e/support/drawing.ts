import type { Page } from "@playwright/test";

/** What the canvas shows, read from the drawn shapes and not from the app's state. */
export interface Drawing {
  readonly nodes: readonly string[];
  /** One per line, as "from to" or "from to weight" with the labels at its ends. */
  readonly edges: readonly string[];
  readonly arrows: number;
  /** Labels of the pinned nodes. */
  readonly pinned: readonly string[];
}

export const readDrawing = (page: Page): Promise<Drawing> =>
  page.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll<SVGGElement>(".graph-canvas .node"),
    ].map((node) => {
      const matrix = node.transform.baseVal.consolidate()?.matrix;
      return {
        label: node.querySelector("text")?.textContent ?? "",
        x: matrix?.e ?? NaN,
        y: matrix?.f ?? NaN,
        pinned: node.querySelector(".node-pin") !== null,
      };
    });
    const nodeNear = ({ x, y }: DOMPoint): string => {
      const away = nodes.map((node) => Math.hypot(node.x - x, node.y - y));
      return nodes[away.indexOf(Math.min(...away))]?.label ?? "?";
    };
    const edges = [
      ...document.querySelectorAll<SVGGElement>(".graph-canvas .edge"),
    ].map((edge) => {
      const line = edge.querySelector<SVGPathElement>(".edge-line");
      if (line === null) return "no line";
      const weight = document.querySelector(
        `.edge-weight[data-edge="${edge.dataset["edge"] ?? ""}"]`,
      );
      return [
        nodeNear(line.getPointAtLength(0)),
        nodeNear(line.getPointAtLength(line.getTotalLength())),
        ...(weight === null ? [] : [weight.textContent]),
      ].join(" ");
    });
    return {
      nodes: nodes.map(({ label }) => label),
      edges,
      arrows: document.querySelectorAll(".graph-canvas .edge-arrow").length,
      pinned: nodes.filter(({ pinned }) => pinned).map(({ label }) => label),
    };
  });
