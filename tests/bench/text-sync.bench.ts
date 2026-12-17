import { expect, it } from "vitest";
import {
  addEdge,
  removeEdge,
  replaceGraph,
} from "../../src/core/commands/index.ts";
import { parseCpText } from "../../src/core/text-cp/index.ts";
import { createEditorStore } from "../../src/store/editor-store.ts";
import { edgeShapes } from "../../src/ui/canvas/edge-geometry.ts";
import { startForceLayout } from "../../src/ui/layout/force-layout.ts";
import { fakeFrames } from "../support/fake-frames.ts";

const N = 200;
const M = 1_000;
/** Spec 8.1: parse and update, at the largest size the editor promises to keep smooth. */
const LIMIT_MS = 100;

/** Different edges for each `step`; every one joins two different nodes. */
const textOf = (step: number): string =>
  [
    `${String(N)} ${String(M)}`,
    ...Array.from({ length: M }, (_, i) => {
      const u = i % N;
      const v = (u + step + Math.floor(i / N)) % N;
      return `${String(u + 1)} ${String(v + 1)} ${String(i % 97)}`;
    }),
  ].join("\n");
const TEXT = textOf(1);
const OTHER_TEXT = textOf(50);

/** The store with force layout listening, as on the page. Its frames never run here. */
function setup() {
  const store = createEditorStore();
  const s = () => store.getState();
  startForceLayout(store, fakeFrames());
  s().setText(TEXT, { replaced: true });
  const draw = () => {
    const { graph, layout } = s().editor;
    if (edgeShapes(graph, layout).length < M) throw new Error("edges missing");
  };
  return { s, draw };
}

it("text to canvas: one more character", async ({ bench }) => {
  const { s, draw } = setup();
  let longer = false;
  const { latency } = await bench("type in the text box", () => {
    longer = !longer;
    s().setText(longer ? `${TEXT}1` : TEXT);
    draw();
  }).run();
  expect(latency.p99).toBeLessThan(LIMIT_MS);
});

it("text to canvas: a whole new text", async ({ bench }) => {
  const { s, draw } = setup();
  let other = false;
  const { latency } = await bench("paste over the text", () => {
    other = !other;
    s().setText(other ? OTHER_TEXT : TEXT, { replaced: true });
    draw();
  }).run();
  expect(latency.p99).toBeLessThan(LIMIT_MS);
});

it("canvas to text: add and delete an edge", async ({ bench }) => {
  const { s, draw } = setup();
  const { latency } = await bench("two canvas edits", () => {
    const id = s().editor.graph.nextEdgeId;
    s().dispatch(addEdge(s().editor, "canvas", 0, 1));
    draw();
    s().dispatch(removeEdge(s().editor, "canvas", id));
    draw();
  }).run();
  expect(latency.p99).toBeLessThan(LIMIT_MS);
});

it("canvas to text: a whole new graph", async ({ bench }) => {
  const { s, draw } = setup();
  const { graph } = parseCpText(OTHER_TEXT);
  if (graph === undefined) throw new Error("no graph");
  const { latency } = await bench("import a graph", () => {
    const after = { graph, layout: new Map() };
    s().dispatch(replaceGraph(s().editor, after, "import"));
    draw();
  }).run();
  expect(latency.p99).toBeLessThan(LIMIT_MS);
});
