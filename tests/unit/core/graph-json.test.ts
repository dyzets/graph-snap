import { describe, expect, it } from "vitest";
import {
  decodeGraphJSON,
  encodeGraphJSON,
} from "../../../src/core/graph-json.ts";
import type { EditorState } from "../../../src/core/graph.ts";
import { MAX_EDGES, MAX_NODES } from "../../../src/core/limits.ts";
import en from "../../../src/i18n/en.json" with { type: "json" };
import { buildGraph } from "../../support/build-graph.ts";
import { snapshot } from "../../support/editor-state.ts";

const base = {
  v: 1,
  directed: false,
  weighted: false,
  indexBase: 0,
  n: 2,
  edges: [[0, 1, null]],
};

const styled: EditorState = {
  graph: {
    directed: true,
    weighted: true,
    indexBase: 1,
    nodes: new Map([
      [0, { id: 0, label: "S" }],
      [1, { id: 1, color: "#B4500A" }],
      [2, { id: 2 }],
    ]),
    edges: new Map([
      [4, { id: 4, u: 0, v: 1, w: 7 }],
      [2, { id: 2, u: 2, v: 2, w: -0.5, color: "#2B59E0" }],
    ]),
    nextEdgeId: 9,
  },
  layout: new Map([[1, { x: 10, y: -20.5, pinned: true }]]),
};

describe("encodeGraphJSON", () => {
  it("writes the form in spec 6.2, with null for empty slots", () => {
    expect(encodeGraphJSON(styled)).toStrictEqual({
      v: 1,
      directed: true,
      weighted: true,
      indexBase: 1,
      n: 3,
      edges: [
        [0, 1, 7],
        [2, 2, -0.5, "#2B59E0"],
      ],
      pos: [null, [10, -20.5, 1], null],
      labels: ["S", null, null],
      colors: [null, "#B4500A", null],
    });
  });

  it("leaves out pos, labels and colors when every entry would be null", () => {
    const state = {
      graph: buildGraph({ n: 2, edges: [[0, 1]] }),
      layout: new Map(),
    };
    expect(encodeGraphJSON(state)).toStrictEqual(base);
  });
});

describe("decodeGraphJSON", () => {
  it("numbers edges 0, 1, 2… in array order and keeps everything else", () => {
    const result = decodeGraphJSON(encodeGraphJSON(styled));
    if (!result.ok) throw new Error(result.error.msg);
    expect(snapshot(result.state)).toStrictEqual({
      ...snapshot(styled),
      nextEdgeId: 2,
      edges: [
        [0, { id: 0, u: 0, v: 1, w: 7 }],
        [1, { id: 1, u: 2, v: 2, w: -0.5, color: "#2B59E0" }],
      ],
    });
  });

  it("accepts a graph exactly at the size limits (D31)", () => {
    const edges = Array.from({ length: MAX_EDGES }, () => [0, 1, null]);
    expect(decodeGraphJSON({ ...base, n: MAX_NODES, edges }).ok).toBe(true);
  });

  const rejected: [string, unknown, string][] = [
    ["null", null, "notAnObject"],
    ["an array", [base], "notAnObject"],
    ["a missing version", { ...base, v: undefined }, "badField"],
    ["an unknown version", { ...base, v: 2 }, "unsupportedVersion"],
    ["a flag that is not a boolean", { ...base, directed: 1 }, "badField"],
    ["an indexBase of 2", { ...base, indexBase: 2 }, "badField"],
    ["a negative n", { ...base, n: -1 }, "badField"],
    ["a fractional n", { ...base, n: 1.5 }, "badField"],
    ["a huge n", { ...base, n: 1e9 }, "tooManyNodes"],
    ["one node too many", { ...base, n: MAX_NODES + 1 }, "tooManyNodes"],
    [
      "one edge too many",
      { ...base, edges: Array(MAX_EDGES + 1).fill([0, 1, null]) },
      "tooManyEdges",
    ],
    ["missing edges", { ...base, edges: undefined }, "badField"],
    ["an edge without w", { ...base, edges: [[0, 1]] }, "badEntry"],
    ["a fractional node", { ...base, edges: [[0, 0.5, null]] }, "badEntry"],
    ["a node equal to n", { ...base, edges: [[0, 2, null]] }, "nodeOutOfRange"],
    ["a negative node", { ...base, edges: [[-1, 0, null]] }, "nodeOutOfRange"],
    [
      "a weight that overflows to Infinity",
      JSON.parse(
        '{"v":1,"directed":false,"weighted":true,"indexBase":0,"n":2,"edges":[[0,1,1e999]]}',
      ),
      "badEntry",
    ],
    [
      "a weighted graph missing a weight",
      { ...base, weighted: true },
      "missingWeight",
    ],
    ["labels of the wrong length", { ...base, labels: ["a"] }, "wrongLength"],
    ["a label that is a number", { ...base, labels: [1, null] }, "badEntry"],
    [
      "a node color with a url",
      { ...base, colors: ["url(https://x.test/)", null] },
      "badColor",
    ],
    [
      "an edge color with a url",
      { ...base, edges: [[0, 1, null, "url(#a)"]] },
      "badColor",
    ],
    [
      "a color with a trailing newline",
      { ...base, colors: ["#2B59E0\n", null] },
      "badColor",
    ],
    ["pos of the wrong length", { ...base, pos: [[0, 0, 0]] }, "wrongLength"],
    [
      "a pinned value of true",
      { ...base, pos: [[0, 0, true], null] },
      "badEntry",
    ],
  ];

  it.each(rejected)("rejects %s", (_name, value, code) => {
    const result = decodeGraphJSON(value);
    if (result.ok) throw new Error("accepted");
    expect(result.error.msg).toBe(`graphJson.error.${code}`);
    // The text exists, and each {{placeholder}} in it has an argument.
    const text = new Map(Object.entries(en.graphJson.error)).get(code);
    if (text === undefined) throw new Error(`${code} is not in en.json`);
    const names = [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    expect(Object.keys(result.error.args ?? {}).sort()).toEqual(names.sort());
  });
});
