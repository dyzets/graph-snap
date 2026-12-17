import { describe, expect, it } from "vitest";
import type { StepEvent } from "../../../src/algorithms/types.ts";
import { createTimeline } from "../../../src/player/timeline.ts";

describe("timeline", () => {
  it("counts steps, not events, and shows a step with all its events", () => {
    const { steps, stateAt } = createTimeline([
      { t: "step", msg: "a" },
      { t: "line", n: 0 },
      { t: "visit", v: 0 },
      { t: "step", msg: "b" },
      { t: "step", msg: "c" },
      { t: "line", n: 4 },
    ]);
    expect(steps).toBe(3);
    const seen = [0, 1, 2, 0].map((k) => {
      const { description, line, examinedNodes } = stateAt(k);
      return [description?.msg, line, examinedNodes.size];
    });
    expect(seen).toEqual([
      ["a", 0, 1],
      ["b", undefined, 0],
      ["c", 4, 0],
      ["a", 0, 1],
    ]);
  });

  it("gives the descriptions of the steps before one, the latest first", () => {
    const { stepsBefore } = createTimeline([
      { t: "step", msg: "a", args: { u: 1 } },
      { t: "line", n: 0 },
      { t: "step", msg: "b" },
      { t: "step", msg: "c" },
      { t: "step", msg: "d" },
    ]);
    const before = (k: number, count: number) =>
      stepsBefore(k, count).map(({ step, description: { msg, args } }) => [
        step,
        msg,
        args,
      ]);
    expect(before(3, 2)).toEqual([
      [2, "c", undefined],
      [1, "b", undefined],
    ]);
    expect(before(1, 4)).toEqual([[0, "a", { u: 1 }]]);
    expect(before(0, 4)).toEqual([]);
  });

  it("is right at and around every snapshot", () => {
    const events = Array.from({ length: 151 }, (_, i): StepEvent => ({
      t: "step",
      msg: String(i),
    }));
    const { steps, stateAt } = createTimeline(events);
    expect(steps).toBe(151);
    for (const k of [0, 48, 49, 50, 51, 99, 100, 149, 150]) {
      expect(stateAt(k).description).toEqual({ msg: String(k) });
    }
  });

  it("has no steps without events, and refuses a step that does not exist", () => {
    expect(createTimeline([]).steps).toBe(0);
    expect(() => createTimeline([]).stateAt(0)).toThrow(RangeError);
    const one = createTimeline([{ t: "step", msg: "a" }]);
    expect(() => one.stateAt(1)).toThrow(RangeError);
    expect(() => one.stateAt(-1)).toThrow(RangeError);
  });
});
