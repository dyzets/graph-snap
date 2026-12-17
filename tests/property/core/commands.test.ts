import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Command } from "../../../src/core/commands/index.ts";
import type { EditorState } from "../../../src/core/graph.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { editorStateArb } from "../../support/arbitraries.ts";
import { snapshot, stepArb, toCommand } from "../../support/editor-state.ts";

const sequenceArb = fc.tuple(
  editorStateArb(),
  fc.array(stepArb, { maxLength: 30 }),
);

/** Runs the steps that fit, returning each command with the state it was applied to. */
function play(
  start: EditorState,
  steps: readonly Parameters<typeof toCommand>[1][],
) {
  const history: {
    command: Command;
    before: EditorState;
    after: EditorState;
  }[] = [];
  let current = start;
  for (const step of steps) {
    const command = toCommand(current, step);
    if (command === undefined) continue;
    const after = command.apply(current);
    history.push({ command, before: current, after });
    current = after;
  }
  return { history, end: current };
}

describe("commands on random states", () => {
  it("always produce a valid graph, with layout only for existing nodes", async () => {
    await fc.assert(
      fc.property(sequenceArb, ([start, steps]) => {
        for (const { after } of play(start, steps).history) {
          expect(validateGraph(after.graph)).toEqual([]);
          for (const id of after.layout.keys())
            expect(after.graph.nodes.has(id)).toBe(true);
        }
      }),
    );
  });

  it("never change the state they are applied to", async () => {
    await fc.assert(
      fc.property(sequenceArb, ([start, steps]) => {
        const before = snapshot(start);
        const { history } = play(start, steps);
        expect(snapshot(start)).toStrictEqual(before);
        for (const { command, after } of history) {
          const kept = snapshot(after);
          command.invert().apply(after);
          expect(snapshot(after)).toStrictEqual(kept);
        }
      }),
    );
  });

  it("are undone exactly, one at a time", async () => {
    await fc.assert(
      fc.property(sequenceArb, ([start, steps]) => {
        for (const { command, before, after } of play(start, steps).history) {
          expect(snapshot(command.invert().apply(after))).toStrictEqual(
            snapshot(before),
          );
        }
      }),
    );
  });

  // Spec 8.2: undoing everything returns exactly to the initial state, and redoing
  // everything returns exactly to the final state.
  it("undo all returns to the start and redo all returns to the end", async () => {
    await fc.assert(
      fc.property(sequenceArb, ([start, steps]) => {
        const { history, end } = play(start, steps);

        let undone = end;
        for (const { command } of [...history].reverse())
          undone = command.invert().apply(undone);
        expect(snapshot(undone)).toStrictEqual(snapshot(start));

        let redone = undone;
        for (const { command } of history) redone = command.apply(redone);
        expect(snapshot(redone)).toStrictEqual(snapshot(end));
      }),
    );
  });
});
