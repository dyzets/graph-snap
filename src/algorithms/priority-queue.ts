import type { EdgeId, NodeId } from "../core/graph.ts";

/** A node waiting with the cost it was found at, and the edge that found it. */
export interface QueueEntry {
  readonly cost: number;
  readonly v: NodeId;
  /** Undefined for the start node. */
  readonly e: EdgeId | undefined;
}

/** Smallest cost first; ties go to the smaller node, then the smaller edge (spec 4.2). */
const before = (a: QueueEntry, b: QueueEntry): boolean => {
  if (a.cost !== b.cost) return a.cost < b.cost;
  if (a.v !== b.v) return a.v < b.v;
  return (a.e ?? -1) < (b.e ?? -1);
};

/**
 * Adds an entry to a list kept in order. The list is shown to the user at every step, so
 * keeping it sorted costs less than sorting a binary heap for display each time.
 */
export function enqueue<T extends QueueEntry>(queue: T[], entry: T): void {
  let low = 0;
  let high = queue.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    const other = queue[middle];
    if (other !== undefined && before(other, entry)) low = middle + 1;
    else high = middle;
  }
  queue.splice(low, 0, entry);
}
