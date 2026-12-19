/** How large the canvas draws things, in units of the graph (D62). */
export interface Appearance {
  /** The diameter of a node. */
  readonly nodeSize: number;
  readonly nodeBorder: number;
  readonly labelSize: number;
  readonly edgeWidth: number;
}

export const DEFAULT_APPEARANCE: Appearance = {
  nodeSize: 42,
  nodeBorder: 1.5,
  labelSize: 15,
  edgeWidth: 2,
};

/**
 * Nodes up to this size fit the distances of the layout, and borders up to this width stay
 * clear of the rings that a run draws around a node.
 */
export const APPEARANCE_RANGES: Readonly<
  Record<
    keyof Appearance,
    { readonly min: number; readonly max: number; readonly step: number }
  >
> = {
  nodeSize: { min: 28, max: 64, step: 2 },
  nodeBorder: { min: 1, max: 5, step: 0.5 },
  labelSize: { min: 10, max: 22, step: 1 },
  edgeWidth: { min: 1, max: 5, step: 0.5 },
};

export const isDefaultAppearance = (a: Appearance): boolean =>
  a.nodeSize === DEFAULT_APPEARANCE.nodeSize &&
  a.nodeBorder === DEFAULT_APPEARANCE.nodeBorder &&
  a.labelSize === DEFAULT_APPEARANCE.labelSize &&
  a.edgeWidth === DEFAULT_APPEARANCE.edgeWidth;

/** Reads saved data. A size that is missing or out of range gets its default. */
export function readAppearance(value: unknown): Appearance {
  const saved = new Map<string, unknown>(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
  const size = (key: keyof Appearance): number => {
    const found = saved.get(key);
    const { min, max } = APPEARANCE_RANGES[key];
    return typeof found === "number" && found >= min && found <= max
      ? found
      : DEFAULT_APPEARANCE[key];
  };
  return {
    nodeSize: size("nodeSize"),
    nodeBorder: size("nodeBorder"),
    labelSize: size("labelSize"),
    edgeWidth: size("edgeWidth"),
  };
}
