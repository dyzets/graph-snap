import { describe, expect, it } from "vitest";
import { addNode, removeNode } from "../../../src/core/commands/index.ts";
import type { EditorState, NodePos } from "../../../src/core/graph.ts";
import {
  createNodeFollower,
  originsOf,
} from "../../../src/ui/import/follow-nodes.ts";
import { buildGraph } from "../../support/build-graph.ts";

function placed(n: number): EditorState {
  const graph = buildGraph({ n, edges: [] });
  const layout = new Map<number, NodePos>(
    [...graph.nodes.keys()].map((id) => [
      id,
      { x: id * 10, y: 0, pinned: false },
    ]),
  );
  return { graph, layout };
}

describe("following nodes through the draft's edits", () => {
  it("drops a deleted node and moves the later ones down", () => {
    const start = placed(4);
    const follower = createNodeFollower(originsOf(start));
    const after = removeNode(start, "canvas", 1).apply(start);
    expect(follower.follow(start, after)).toEqual([0, 2, 3]);
  });

  it("gives a node put back by undo its origin again", () => {
    const start = placed(4);
    const follower = createNodeFollower(originsOf(start));
    const remove = removeNode(start, "canvas", 2);
    const without = remove.apply(start);
    follower.follow(start, without);
    const back = remove.invert().apply(without);
    expect(follower.follow(without, back)).toEqual([0, 1, 2, 3]);
  });

  it("follows several deletions, last node included", () => {
    let state = placed(5);
    const follower = createNodeFollower(originsOf(state));
    for (const id of [4, 0, 1]) {
      const next = removeNode(state, "canvas", id).apply(state);
      follower.follow(state, next);
      state = next;
    }
    expect(follower.follow(state, state)).toEqual([1, 3]);
  });

  it("a new node has no origin", () => {
    const start = placed(2);
    const follower = createNodeFollower(originsOf(start));
    const after = addNode(start, "canvas", { x: 5, y: 5 }).apply(start);
    expect(follower.follow(start, after)).toEqual([0, 1, undefined]);
  });
});
