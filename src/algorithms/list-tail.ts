/** Lists of a tour or a base array are cut to their end in the panel (D72). */
export const LIST_LIMIT = 50;

/** The last LIST_LIMIT items, after a `…` when some were left out. */
export function lastItems(items: readonly string[]): string[] {
  return items.length > LIST_LIMIT
    ? ["…", ...items.slice(-LIST_LIMIT)]
    : [...items];
}
