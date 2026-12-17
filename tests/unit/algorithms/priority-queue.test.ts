import * as fc from "fast-check";
import { expect, it } from "vitest";
import {
  enqueue,
  type QueueEntry,
} from "../../../src/algorithms/priority-queue.ts";

const small = fc.nat({ max: 3 });

it("keeps entries by cost, then node, then edge", async () => {
  await fc.assert(
    fc.property(
      fc.array(fc.record({ cost: small, v: small, e: small })),
      (entries) => {
        const queue: QueueEntry[] = [];
        for (const entry of entries) enqueue(queue, entry);
        expect(queue).toEqual(
          [...entries].sort(
            (a, b) => a.cost - b.cost || a.v - b.v || a.e - b.e,
          ),
        );
      },
    ),
  );
});
