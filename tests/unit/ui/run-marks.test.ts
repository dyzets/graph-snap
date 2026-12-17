import { describe, expect, it } from "vitest";
import type { StepEvent } from "../../../src/algorithms/types.ts";
import { INITIAL_STATE, reduce } from "../../../src/player/state.ts";
import { edgeMark, nodeMarks } from "../../../src/ui/canvas/run-marks.ts";

const after = (...events: StepEvent[]) => events.reduce(reduce, INITIAL_STATE);
const step: StepEvent = { t: "step", msg: "" };

describe("marks of a run", () => {
  it("an edge looks examined during its step, and then as decided", () => {
    const during = after(
      { t: "examine", e: 1, from: 0, to: 1 },
      { t: "select", e: 1 },
      { t: "reject", e: 2, why: "" },
    );
    expect([0, 1, 2].map((e) => edgeMark(during, e))).toEqual([
      undefined,
      "examined",
      "rejected",
    ]);
    expect(edgeMark(reduce(during, step), 1)).toBe("selected");
  });

  it("a node is reached, then finished, and may be current besides", () => {
    const reached = after({ t: "setLabel", v: 0, text: "0" });
    const current = reduce(reached, { t: "visit", v: 0 });
    const finished = reduce(current, { t: "finish", v: 0 });
    expect(
      [INITIAL_STATE, reached, current, finished, reduce(finished, step)].map(
        (state) => nodeMarks(state, 0),
      ),
    ).toEqual([
      "",
      "run-reached",
      "run-reached run-current",
      "run-finished run-current",
      "run-finished",
    ]);
  });
});
