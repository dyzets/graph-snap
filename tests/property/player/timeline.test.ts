import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { StepEvent } from "../../../src/algorithms/types.ts";
import { INITIAL_STATE, reduce } from "../../../src/player/state.ts";
import { createTimeline } from "../../../src/player/timeline.ts";

const id = fc.nat({ max: 6 });
const name = fc.constantFrom("a", "b");
const is = <T extends string>(t: T) => fc.constant(t);

/** Any event, whether or not an algorithm would emit it there. */
const eventArb: fc.Arbitrary<StepEvent> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ t: is("step"), msg: fc.string() }) },
  fc.record({ t: is("line"), n: id }),
  fc.record({ t: is("visit"), v: id }),
  fc.record({ t: is("finish"), v: id }),
  fc.record({ t: is("examine"), e: id, from: id, to: id }),
  fc.record({ t: is("relax"), e: id, from: id, to: id, old: id, new: id }),
  fc.record({ t: is("select"), e: id }),
  fc.record({ t: is("reject"), e: id, why: name }),
  fc.record({
    t: is("edgeKind"),
    e: id,
    kind: fc.constantFrom("tree", "back", "forward", "cross"),
  }),
  fc.record({ t: is("setLabel"), v: id, text: name }),
  fc.record({ t: is("ds"), name, items: fc.array(name, { maxLength: 3 }) }),
  fc.record({ t: is("table"), name, values: fc.array(id, { maxLength: 3 }) }),
  fc.record({ t: is("group"), v: id, group: id }),
);

const sequenceArb = fc
  .array(eventArb, { maxLength: 200, size: "max" })
  .map((events): StepEvent[] => [{ t: "step", msg: "first" }, ...events]);

describe("timeline on random events", () => {
  it("shows the same at any step, in any order, as playing from the start", async () => {
    await fc.assert(
      fc.property(
        sequenceArb,
        fc.array(fc.nat(), { minLength: 1, maxLength: 5 }),
        (events, jumps) => {
          const starts = events.flatMap((event, i) =>
            event.t === "step" ? [i] : [],
          );
          const { steps, stateAt } = createTimeline(events);
          expect(steps).toBe(starts.length);
          for (const jump of jumps) {
            const k = jump % steps;
            const played = events.slice(0, starts[k + 1]);
            expect(stateAt(k)).toStrictEqual(
              played.reduce(reduce, INITIAL_STATE),
            );
          }
        },
      ),
    );
  });

  it("reduce never changes the state it is given", async () => {
    await fc.assert(
      fc.property(sequenceArb, eventArb, (events, next) => {
        const state = events.reduce(reduce, INITIAL_STATE);
        const before = structuredClone(state);
        reduce(state, next);
        expect(state).toStrictEqual(before);
      }),
    );
  });
});
