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
