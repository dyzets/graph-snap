import {
  componentRange,
  edgeRange,
  isIn,
  NODE_RANGE,
  type RandomGraphOptions,
  type Range,
  WEIGHT_RANGE,
} from "../../core/random-graph.ts";

/** What the fields hold while they are typed in (D68). */
export interface RandomFields {
  readonly nodes: string;
  /** As last typed by the user, even while another number is shown to fit. */
  readonly edges: string;
  /** The last number typed was the edges: show it as it is, even out of range. */
  readonly edgesTyped: boolean;
  readonly components: string;
  readonly tree: boolean;
  readonly indexBase: 0 | 1;
  readonly weighted: boolean;
  readonly minWeight: string;
  readonly maxWeight: string;
}

export type NumberField =
  "nodes" | "edges" | "components" | "minWeight" | "maxWeight";

export const DEFAULT_FIELDS: Omit<RandomFields, "indexBase" | "weighted"> = {
  nodes: "8",
  edges: "12",
  edgesTyped: false,
  components: "1",
  tree: false,
  minWeight: "1",
  maxWeight: "20",
};

export interface RandomForm {
  /** The edges to show: follows the other fields until the user types it. */
  readonly edges: string;
  /** Undefined while it depends on a field that is out of range. */
  readonly ranges: Readonly<Record<NumberField, Range | undefined>>;
  readonly invalid: ReadonlySet<NumberField>;
  /** Undefined while a field is out of range. */
  readonly options: Omit<RandomGraphOptions, "directed"> | undefined;
}

const read = (text: string): number =>
  text.trim() === "" ? Number.NaN : Number(text);

export function readRandomForm(fields: RandomFields): RandomForm {
  const nodes = read(fields.nodes);
  const components = read(fields.components);
  const [min, max] = [read(fields.minWeight), read(fields.maxWeight)];

  const nodesFit = isIn(nodes, NODE_RANGE);
  const forComponents = nodesFit ? componentRange(nodes) : undefined;
  const forEdges =
    forComponents && isIn(components, forComponents)
      ? edgeRange(nodes, components)
      : undefined;
  let edges = read(fields.edges);
  if (forEdges && fields.tree) edges = forEdges.min;
  else if (forEdges && !fields.edgesTyped && !Number.isNaN(edges)) {
    edges = Math.min(forEdges.max, Math.max(forEdges.min, edges));
  }
  const ranges = {
    nodes: NODE_RANGE,
    edges: forEdges,
    components: forComponents,
    minWeight: WEIGHT_RANGE,
    maxWeight: isIn(min, WEIGHT_RANGE)
      ? { min, max: WEIGHT_RANGE.max }
      : undefined,
  };

  const values = { nodes, edges, components };
  const invalid = new Set<NumberField>();
  const check = (field: NumberField, value: number) => {
    const range = ranges[field];
    if (range !== undefined && !isIn(value, range)) invalid.add(field);
  };
  check("nodes", nodes);
  check("components", components);
  check("edges", edges);
  if (fields.weighted) {
    check("minWeight", min);
    check("maxWeight", max);
  }
  return {
    edges:
      forEdges && (fields.tree || !fields.edgesTyped) && !Number.isNaN(edges)
        ? String(edges)
        : fields.edges,
    ranges,
    invalid,
    options:
      invalid.size > 0
        ? undefined
        : {
            ...values,
            indexBase: fields.indexBase,
            weights: fields.weighted ? { min, max } : undefined,
          },
  };
}
