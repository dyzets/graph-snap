import { describe, expect, it } from "vitest";
import type { EditorState } from "../../../src/core/graph.ts";
import {
  createShareLink,
  isSameAsLink,
  MAX_LINK_LENGTH,
  readShareLink,
} from "../../../src/share/share-link.ts";
import { buildGraph } from "../../support/build-graph.ts";

const PAGE = "https://example.test/graph-snap/";
const hashOf = (url: string) => url.slice(url.indexOf("#"));
const open = (url: string) => readShareLink(hashOf(url));

const state: EditorState = {
  graph: buildGraph({ n: 2, edges: [[0, 1, 4]], weighted: true }),
  layout: new Map([
    [0, { x: 3.4, y: -2.6, pinned: true }],
    [1, { x: -0.2, y: 80, pinned: false }],
  ]),
};

/** Grid positions with many digits, as the layout gives them. */
const large = (n: number, m: number): EditorState => ({
  graph: buildGraph({
    n,
    edges: Array.from(
      { length: m },
      (_, i) => [(i * 31) % n, (i * 17 + 5) % n] as const,
    ),
  }),
  layout: new Map(
    Array.from({ length: n }, (_, id) => [
      id,
      { x: Math.sin(id) * 4_000, y: Math.cos(id * 7) * 4_000, pinned: false },
    ]),
  ),
});

describe("share links", () => {
  it("carries the graph and its positions, in whole units, after the #", () => {
    const { url, withoutPositions, tooLong } = createShareLink(state, PAGE);
    expect(url.startsWith(`${PAGE}#g=`)).toBe(true);
    expect(url.slice(PAGE.length)).toMatch(/^#g=[\w+$-]+$/);
    expect([withoutPositions, tooLong]).toEqual([false, false]);
    expect(open(url)).toStrictEqual({
      kind: "loaded",
      state: {
        graph: state.graph,
        layout: new Map([
          [0, { x: 3, y: -3, pinned: true }],
          [1, { x: 0, y: 80, pinned: false }],
        ]),
      },
    });
  });

  it("leaves the positions out when the link would be too long", () => {
    const big = large(900, 900);
    const link = createShareLink(big, PAGE);
    expect([link.withoutPositions, link.tooLong]).toEqual([true, false]);
    expect(link.url.length).toBeLessThanOrEqual(MAX_LINK_LENGTH);
    expect(open(link.url)).toStrictEqual({
      kind: "loaded",
      state: { graph: big.graph, layout: new Map() },
    });
  });

  it("still makes a link that is too long without positions (D9)", () => {
    const big = large(2_000, 10_000);
    const link = createShareLink(big, PAGE);
    expect([link.withoutPositions, link.tooLong]).toEqual([true, true]);
    expect(open(link.url)).toMatchObject({ kind: "loaded" });
  });

  it("finds no graph in other addresses", () => {
    for (const hash of ["", "#", "#top", "#graph=abc"]) {
      expect(readShareLink(hash)).toEqual({ kind: "none" });
    }
  });

  it("opens a link in which a chat app turned + into a space", () => {
    const url = createShareLink(large(40, 60), PAGE).url;
    expect(url).toContain("+");
    expect(open(url.replaceAll("+", " "))).toEqual(open(url));
  });

  it("gives a reason for a link that was cut off, or is no graph", () => {
    const { url } = createShareLink(state, PAGE);
    const unreadable = {
      kind: "invalid",
      reason: { msg: "share.error.unreadable" },
    };
    expect(open(url.slice(0, -20))).toEqual(unreadable);
    expect(readShareLink("#g=")).toEqual(unreadable);
    expect(readShareLink("#g=%%%")).toEqual(unreadable);
  });
});

describe("isSameAsLink", () => {
  const link = (shared: EditorState): EditorState => {
    const result = open(createShareLink(shared, PAGE).url);
    if (result.kind !== "loaded") throw new Error(result.kind);
    return result.state;
  };

  it("does not mind the rounding", () => {
    expect(isSameAsLink(state, link(state))).toBe(true);
  });

  it("sees other positions, but not when the link has none", () => {
    const moved = { ...state, layout: new Map(state.layout) };
    moved.layout.set(0, { x: 50, y: 50, pinned: true });
    expect(isSameAsLink(moved, link(state))).toBe(false);
    expect(
      isSameAsLink(moved, link({ graph: state.graph, layout: new Map() })),
    ).toBe(true);
  });

  it("sees another graph", () => {
    const other = { ...state, graph: { ...state.graph, directed: true } };
    expect(isSameAsLink(other, link(state))).toBe(false);
  });
});

interface Fixture {
  readonly hash: string;
  readonly directed: boolean;
  readonly weighted: boolean;
  readonly indexBase: number;
  readonly nodes: readonly object[];
  readonly edges: readonly object[];
  readonly positions: readonly object[];
}

// Links that people have sent must open forever. Add files for a new version; never change
// or delete one (CLAUDE.md, rule 3).
const fixtures = Object.entries(
  import.meta.glob<Fixture>("../../fixtures/share-links/*.json", {
    eager: true,
    import: "default",
  }),
);

describe("links of every version so far", () => {
  it("has links to open", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(4);
  });

  it.each(fixtures)("opens %s", (_, { hash, ...expected }) => {
    const result = readShareLink(hash);
    if (result.kind !== "loaded") throw new Error(result.kind);
    const { graph, layout } = result.state;
    expect({
      directed: graph.directed,
      weighted: graph.weighted,
      indexBase: graph.indexBase,
      nodes: [...graph.nodes.values()],
      edges: [...graph.edges.values()],
      positions: [...layout].map(([id, pos]) => ({ id, ...pos })),
    }).toEqual(expected);
  });
});
