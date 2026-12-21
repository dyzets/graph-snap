import type { I18nKey } from "../core/i18n-key.ts";

/** Groups of the algorithm picker, in the order they are shown (D81). */
export const CATEGORIES = [
  "traversal",
  "shortestPath",
  "order",
  "connectivity",
  "spanningTree",
  "tree",
] as const;

export type AlgoCategory = (typeof CATEGORIES)[number];

export const categoryName = (category: AlgoCategory): I18nKey =>
  `algo.category.${category}`;
