import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";

// Spec section 10: the player goes forward, back and to any step, and pseudocode and data
// structures match at every step.

/** A worse edge first, a self-loop, an edge back, and a node out of reach when directed. */
const GRAPH = "5 7\n1 2 4\n1 3 1\n3 2 2\n2 2 5\n2 4 1\n2 1 3\n5 4 2";

/**
 * Undirected: the same edges, so equal weights, a parallel edge and a self-loop, and a node
 * of its own, so that a spanning tree cannot be found.
 */
const FOREST = GRAPH.replace("5 7", "6 7");

/** A DAG where a parallel edge counts twice and nodes are freed out of their order. */
const DAG = "5 7\n1 2\n1 3\n3 2\n2 4\n5 4\n1 3\n3 4";

/** What the node table shows besides the state (spec 4.4). */
type TableMode =
  /** Each node's value on the canvas, with this text where there is none. */
  | { readonly kind: "nodes"; readonly noValue: string }
  /** Values of their own, such as in-degrees: a last column of the trace. */
  | { readonly kind: "column" }
  | { readonly kind: "none" };

interface Trace {
  readonly name: string;
  readonly graph: string;
  readonly directed: boolean;
  /** Read in this order, and separated by ‖ in the trace. */
  readonly structures: readonly string[];
  readonly table: TableMode;
  readonly steps: readonly string[];
  /** The graph of the longer run. */
  readonly long: {
    readonly directed: boolean;
    /** Edges only from a smaller node to a larger one. */
    readonly dag: boolean;
    readonly edges: number;
  };
}

/**
 * Worked out by hand from the pseudocode and the conventions of spec 4.2 and D41–D47, not
 * copied from the app. A row is one step: the pseudocode line, counted from 1 | the items
 * of each structure | the nodes in order, with their value, * for the current one, ✓ for
 * finished ones and :C1 for their component | the edges in the order of the text, as
 * e(xamined), s(elected), r(ejected) or - | for some, the table by node.
 */
const TRACES: readonly Trace[] = [
  {
    name: en.algo.bfs.name,
    graph: GRAPH,
    directed: true,
    structures: [en.algo.ds.queue],
    table: { kind: "nodes", noValue: "∞" },
    long: { directed: false, dag: false, edges: 60 },
    steps: [
      "1 | 1 | 0 – – – – | -------",
      "3 |  | 0* – – – – | -------",
      "6 | 2 | 0* 1 – – – | e------",
      "6 | 2 3 | 0* 1 1 – – | se-----",
      "4 | 2 3 | 0✓ 1 1 – – | ss-----",
      "3 | 3 | 0✓ 1* 1 – – | ss-----",
      "6 | 3 4 | 0✓ 1* 1 2 – | ss--e--",
      "5 | 3 4 | 0✓ 1* 1 2 – | ss--se-",
      "4 | 3 4 | 0✓ 1✓ 1 2 – | ss--sr-",
      "3 | 4 | 0✓ 1✓ 1* 2 – | ss--sr-",
      "5 | 4 | 0✓ 1✓ 1* 2 – | sse-sr-",
      "4 | 4 | 0✓ 1✓ 1✓ 2 – | ssr-sr-",
      "3 |  | 0✓ 1✓ 1✓ 2* – | ssr-sr-",
      "4 |  | 0✓ 1✓ 1✓ 2✓ – | ssr-sr-",
      "2 |  | 0✓ 1✓ 1✓ 2✓ – | ssr-sr-",
    ],
  },
  {
    name: en.algo.dfs.name,
    graph: GRAPH,
    directed: true,
    structures: [en.algo.ds.stack],
    table: { kind: "nodes", noValue: "/" },
    long: { directed: false, dag: false, edges: 60 },
    steps: [
      "1 | 1 | 1/* – – – – | -------",
      "4 | 1 | 1/* – – – – | e------",
      "1 | 2 1 | 1/ 2/* – – – | s------",
      "4 | 2 1 | 1/ 2/* – – – | s---e--",
      "1 | 4 2 1 | 1/ 2/ – 3/* – | s---s--",
      "6 | 2 1 | 1/ 2/ – 3/4✓ – | s---s--",
      "5 | 2 1 | 1/ 2/* – 3/4✓ – | s---se-",
      "6 | 1 | 1/ 2/5✓ – 3/4✓ – | s---sr-",
      "4 | 1 | 1/* 2/5✓ – 3/4✓ – | se--sr-",
      "1 | 3 1 | 1/ 2/5✓ 6/* 3/4✓ – | ss--sr-",
      "5 | 3 1 | 1/ 2/5✓ 6/* 3/4✓ – | sse-sr-",
      "6 | 1 | 1/ 2/5✓ 6/7✓ 3/4✓ – | ssr-sr-",
      "6 |  | 1/8✓ 2/5✓ 6/7✓ 3/4✓ – | ssr-sr-",
      // The summary belongs to no line.
      " |  | 1/8✓ 2/5✓ 6/7✓ 3/4✓ – | ssr-sr-",
    ],
  },
  {
    name: en.algo.dijkstra.name,
    graph: GRAPH,
    directed: true,
    structures: [en.algo.ds.priorityQueue],
    table: { kind: "nodes", noValue: "∞" },
    long: { directed: false, dag: false, edges: 60 },
    steps: [
      "1 | (0, 1) | 0 – – – – | -------",
      "3 |  | 0*✓ – – – – | -------",
      "8 | (4, 2) | 0*✓ 4 – – – | e------",
      "8 | (1, 3) (4, 2) | 0*✓ 4 1 – – | se-----",
      "3 | (4, 2) | 0✓ 4 1*✓ – – | ss-----",
      "8 | (3, 2) (4, 2) | 0✓ 3 1*✓ – – | rse----",
      "3 | (4, 2) | 0✓ 3*✓ 1✓ – – | rss----",
      "8 | (4, 2) (4, 4) | 0✓ 3*✓ 1✓ 4 – | rss-e--",
      "7 | (4, 2) (4, 4) | 0✓ 3*✓ 1✓ 4 – | rss-se-",
      "4 | (4, 4) | 0✓ 3✓ 1✓ 4 – | rss-sr-",
      "3 |  | 0✓ 3✓ 1✓ 4*✓ – | rss-sr-",
      "2 |  | 0✓ 3✓ 1✓ 4✓ – | rss-sr-",
    ],
  },
  {
    // Sorted: (1, 1–3) (1, 2–4) (2, 3–2) (2, 5–4) (3, 2–1) (4, 1–2) (5, 2–2). Joining two
    // sets keeps the id of the larger one, or of the set of u when both are as large.
    name: en.algo.kruskal.name,
    graph: FOREST,
    directed: false,
    structures: [en.algo.ds.nextEdges, en.algo.ds.sets],
    table: { kind: "none" },
    long: { directed: false, dag: false, edges: 120 },
    steps: [
      "1 |  ‖ {1} {2} {3} {4} {5} {6} | – – – – – – | -------",
      "2 | (1, 1–3) (1, 2–4) (2, 3–2) (2, 5–4) (3, 2–1) (4, 1–2) (5, 2–2) ‖ {1} {2} {3} {4} {5} {6} | – – – – – – | -------",
      "5 | (1, 2–4) (2, 3–2) (2, 5–4) (3, 2–1) (4, 1–2) (5, 2–2) ‖ {1, 3} {2} {4} {5} {6} | –* – –* – – – | -e-----",
      "5 | (2, 3–2) (2, 5–4) (3, 2–1) (4, 1–2) (5, 2–2) ‖ {2, 4} {1, 3} {5} {6} | – –* – –* – – | -s--e--",
      "5 | (2, 5–4) (3, 2–1) (4, 1–2) (5, 2–2) ‖ {1, 2, 3, 4} {5} {6} | – –* –* – – – | -se-s--",
      "5 | (3, 2–1) (4, 1–2) (5, 2–2) ‖ {1, 2, 3, 4, 5} {6} | – – – –* –* – | -ss-s-e",
      "4 | (4, 1–2) (5, 2–2) ‖ {1, 2, 3, 4, 5} {6} | –* –* – – – – | -ss-ses",
      "4 | (5, 2–2) ‖ {1, 2, 3, 4, 5} {6} | –* –* – – – – | ess-srs",
      "4 |  ‖ {1, 2, 3, 4, 5} {6} | – –* – – – – | rssesrs",
      "6 |  ‖ {1, 2, 3, 4, 5} {6} | – – – – – – | rssrsrs",
    ],
  },
  {
    // From 1. The heap goes by weight, then by the node it leads to, then by edge (spec
    // 4.2); a self-loop has a step of its own before the push (D42).
    name: en.algo.prim.name,
    graph: FOREST,
    directed: false,
    structures: [en.algo.ds.edgeHeap, en.algo.ds.inTree],
    table: { kind: "none" },
    long: { directed: false, dag: false, edges: 120 },
    steps: [
      "1 |  ‖ 1 | –*✓ – – – – – | -------",
      "1 | (1, 1–3) (3, 1–2) (4, 1–2) ‖ 1 | –*✓ – – – – – | ee---e-",
      "5 | (3, 1–2) (4, 1–2) ‖ 3 1 | –*✓ – –*✓ – – – | -e-----",
      "6 | (2, 3–2) (3, 1–2) (4, 1–2) ‖ 3 1 | –✓ – –*✓ – – – | -se----",
      "5 | (3, 1–2) (4, 1–2) ‖ 2 3 1 | –✓ –*✓ –*✓ – – – | -se----",
      "6 | (3, 1–2) (4, 1–2) ‖ 2 3 1 | –✓ –*✓ –✓ – – – | -sse---",
      "6 | (1, 2–4) (3, 1–2) (4, 1–2) ‖ 2 3 1 | –✓ –*✓ –✓ – – – | -ssre--",
      "5 | (3, 1–2) (4, 1–2) ‖ 4 2 3 1 | –✓ –*✓ –✓ –*✓ – – | -ssre--",
      "6 | (2, 4–5) (3, 1–2) (4, 1–2) ‖ 4 2 3 1 | –✓ –✓ –✓ –*✓ – – | -ssrs-e",
      "5 | (3, 1–2) (4, 1–2) ‖ 5 4 2 3 1 | –✓ –✓ –✓ –*✓ –*✓ – | -ssrs-e",
      "4 | (4, 1–2) ‖ 5 4 2 3 1 | –*✓ –*✓ –✓ –✓ –✓ – | -ssrses",
      "4 |  ‖ 5 4 2 3 1 | –*✓ –*✓ –✓ –✓ –✓ – | essrsrs",
      "7 |  ‖ 6 5 4 2 3 1 | –✓ –✓ –✓ –✓ –✓ –*✓ | rssrsrs",
      "8 |  ‖ 6 5 4 2 3 1 | –✓ –✓ –✓ –✓ –✓ –✓ | rssrsrs",
    ],
  },
  {
    // In-degrees 0 2 2 3 0. A node's label is its place, from the moment it is queued (D45).
    name: en.algo.topo.name,
    graph: DAG,
    directed: true,
    structures: [en.algo.ds.queue, en.algo.ds.order],
    table: { kind: "column" },
    long: { directed: true, dag: true, edges: 120 },
    steps: [
      "1 |  ‖  | – – – – – | ------- | 0 2 2 3 0",
      "2 | 1 5 ‖  | 1 – – – 2 | ------- | 0 2 2 3 0",
      "4 | 5 ‖ 1 | 1*✓ – – – 2 | ------- | 0 2 2 3 0",
      "6 | 5 ‖ 1 | 1*✓ – – – 2 | e------ | 0 1 2 3 0",
      "6 | 5 ‖ 1 | 1*✓ – – – 2 | re----- | 0 1 1 3 0",
      "7 | 5 3 ‖ 1 | 1*✓ – 3 – 2 | rr---e- | 0 1 0 3 0",
      "4 | 3 ‖ 1 5 | 1✓ – 3 – 2*✓ | rr---r- | 0 1 0 3 0",
      "6 | 3 ‖ 1 5 | 1✓ – 3 – 2*✓ | rr--er- | 0 1 0 2 0",
      "4 |  ‖ 1 5 3 | 1✓ – 3*✓ – 2✓ | rr--rr- | 0 1 0 2 0",
      "7 | 2 ‖ 1 5 3 | 1✓ 4 3*✓ – 2✓ | rre-rr- | 0 0 0 2 0",
      "6 | 2 ‖ 1 5 3 | 1✓ 4 3*✓ – 2✓ | rrr-rre | 0 0 0 1 0",
      "4 |  ‖ 1 5 3 2 | 1✓ 4*✓ 3✓ – 2✓ | rrr-rrr | 0 0 0 1 0",
      "7 | 4 ‖ 1 5 3 2 | 1✓ 4*✓ 3✓ 5 2✓ | rrrerrr | 0 0 0 0 0",
      "4 |  ‖ 1 5 3 2 4 | 1✓ 4✓ 3✓ 5*✓ 2✓ | rrrrrrr | 0 0 0 0 0",
      "9 |  ‖ 1 5 3 2 4 | 1✓ 4✓ 3✓ 5✓ 2✓ | rrrrrrr | 0 0 0 0 0",
    ],
  },
  {
    // Nodes show num/low. {1, 2, 3} through 1 → 3 → 2 → 1; 4 and 5 alone (D47).
    name: en.algo.scc.name,
    graph: GRAPH,
    directed: true,
    structures: [
      en.algo.ds.stack,
      en.algo.ds.components,
      en.algo.ds.condensation,
    ],
    table: { kind: "nodes", noValue: "/" },
    long: { directed: true, dag: false, edges: 120 },
    steps: [
      "2 | 1 ‖  ‖  | 1/1* – – – – | -------",
      "4 | 1 ‖  ‖  | 1/1* – – – – | e------",
      "2 | 2 1 ‖  ‖  | 1/1 2/2* – – – | s------",
      "7 | 2 1 ‖  ‖  | 1/1 2/2* – – – | s--e---",
      "4 | 2 1 ‖  ‖  | 1/1 2/2* – – – | s--se--",
      "2 | 4 2 1 ‖  ‖  | 1/1 2/2 – 3/3* – | s--ss--",
      "9 | 2 1 ‖ C1 {4} ‖  | 1/1 2/2 – 3/3*✓:C1 – | s--ss--",
      "5 | 2 1 ‖ C1 {4} ‖  | 1/1 2/2* – 3/3✓:C1 – | s--se--",
      "7 | 2 1 ‖ C1 {4} ‖  | 1/1 2/1* – 3/3✓:C1 – | s--sre-",
      "5 | 2 1 ‖ C1 {4} ‖  | 1/1* 2/1 – 3/3✓:C1 – | e--srs-",
      "4 | 2 1 ‖ C1 {4} ‖  | 1/1* 2/1 – 3/3✓:C1 – | se-srs-",
      "2 | 3 2 1 ‖ C1 {4} ‖  | 1/1 2/1 4/4* 3/3✓:C1 – | ss-srs-",
      "7 | 3 2 1 ‖ C1 {4} ‖  | 1/1 2/1 4/2* 3/3✓:C1 – | ssesrs-",
      "5 | 3 2 1 ‖ C1 {4} ‖  | 1/1* 2/1 4/2 3/3✓:C1 – | sessrs-",
      "9 |  ‖ C1 {4} C2 {1, 2, 3} ‖  | 1/1*✓:C2 2/1✓:C2 4/2✓:C2 3/3✓:C1 – | ssssrs-",
      "2 | 5 ‖ C1 {4} C2 {1, 2, 3} ‖  | 1/1✓:C2 2/1✓:C2 4/2✓:C2 3/3✓:C1 5/5* | ssssrs-",
      "6 | 5 ‖ C1 {4} C2 {1, 2, 3} ‖  | 1/1✓:C2 2/1✓:C2 4/2✓:C2 3/3✓:C1 5/5* | ssssrse",
      "9 |  ‖ C1 {4} C2 {1, 2, 3} C3 {5} ‖  | 1/1✓:C2 2/1✓:C2 4/2✓:C2 3/3✓:C1 5/5*✓:C3 | ssssrsr",
      "1 |  ‖ C1 {4} C2 {1, 2, 3} C3 {5} ‖ C2 → C1 C3 → C1 | 1/1✓:C2 2/1✓:C2 4/2✓:C2 3/3✓:C1 5/5✓:C3 | ssssrsr",
    ],
  },
];

const pickAlgorithm = (page: Page, name: string) =>
  page.getByRole("combobox", { name: en.player.algorithm }).selectOption(name);
const run = (page: Page) =>
  page.locator(".run-controls").getByRole("button", { name: en.player.run });

/** Everything the page shows of one step, read at one moment. */
const readStep = (page: Page, structures: readonly string[]) =>
  page.evaluate((names) => {
    const all = (selector: string, root: ParentNode = document) => [
      ...root.querySelectorAll(selector),
    ];
    const texts = (selector: string, root?: ParentNode) =>
      all(selector, root).map((element) => element.textContent);
    const line = all(".pseudocode li").findIndex((row) =>
      row.hasAttribute("aria-current"),
    );
    const items = names.map((name) =>
      all("section[aria-label]")
        .filter((section) => section.getAttribute("aria-label") === name)
        .flatMap((section) => texts("li", section))
        .join(" "),
    );
    const nodes = all(".graph-canvas .node").map((node) => {
      const value =
        node.querySelector(".node-value:not(.node-component)")?.textContent ??
        "–";
      const current = node.querySelector(".node-halo") === null ? "" : "*";
      const finished = node.querySelector(".node-ring") === null ? "" : "✓";
      const component = node.querySelector(".node-component")?.textContent;
      return `${value}${current}${finished}${component ? `:${component}` : ""}`;
    });
    const edges = all(".graph-canvas .edge").map(
      ({ classList }) =>
        ["examined", "selected", "rejected"].find((mark) =>
          classList.contains(`run-${mark}`),
        )?.[0] ?? "-",
    );
    return {
      trace: [
        line < 0 ? "" : String(line + 1),
        items.join(" ‖ "),
        nodes.join(" "),
        edges.join(""),
      ].join(" | "),
      table: all(".node-table tbody tr").map((row) => ({
        value: texts(".node-table-value", row).join("/"),
        state: texts(".node-table-state", row).join(""),
      })),
      description: texts(".step-box p"),
      kinds: texts(".edge-kinds div"),
    };
  }, structures);
type Step = Awaited<ReturnType<typeof readStep>>;

const expectPosition = (page: Page, step: number, steps: number) =>
  expect(page.locator(".player-position")).toHaveText(
    `Step ${String(step + 1)} / ${String(steps)}`,
  );

/** Plays to the end by key, and returns what every step showed. */
async function walk(
  page: Page,
  steps: number,
  structures: readonly string[],
): Promise<Step[]> {
  const seen: Step[] = [];
  for (let k = 0; k < steps; k++) {
    if (k > 0) await page.keyboard.press("ArrowRight");
    await expectPosition(page, k, steps);
    seen.push(await readStep(page, structures));
  }
  return seen;
}

/** Back by key to the start, then to steps far apart with the slider. */
async function expectSameAgain(
  page: Page,
  seen: readonly Step[],
  structures: readonly string[],
): Promise<void> {
  const steps = seen.length;
  const expectStep = async (k: number, how: string) => {
    await expectPosition(page, k, steps);
    expect(
      await readStep(page, structures),
      `step ${String(k + 1)}, ${how}`,
    ).toEqual(seen[k]);
  };
  for (let k = steps - 2; k >= 0; k--) {
    await page.keyboard.press("ArrowLeft");
    await expectStep(k, "going back");
  }
  const slider = page.getByRole("slider");
  for (const part of [0.5, 1, 0.2, 0.9, 0.1, 0.6, 0]) {
    const k = Math.round(part * (steps - 1));
    await slider.fill(String(k + 1));
    await expectStep(k, "by the slider");
  }
  await page.keyboard.press("End");
  await expectStep(steps - 1, "by End");
  await page.keyboard.press("Home");
  await expectStep(0, "by Home");
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
});

/** Directed is part of the graph, not of the text (D46): set it to what the trace needs. */
async function setDirected(page: Page, directed: boolean): Promise<void> {
  const toggle = page.getByRole("switch", {
    name: en.input.directed,
    exact: true,
  });
  if ((await toggle.getAttribute("aria-checked")) !== String(directed)) {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute("aria-checked", String(directed));
}

/** The state column says in words what the marks on a node say (spec 4.4). */
const stateOfNode = (node: string): string =>
  node.includes("*")
    ? `● ${en.player.current}`
    : node.includes("✓")
      ? `✓ ${en.player.finished}`
      : node === "–"
        ? "–"
        : en.player.reached;

for (const trace of TRACES) {
  const { name, structures, table: mode, steps } = trace;

  test(`${name} shows the steps worked out by hand, in any order`, async ({
    page,
  }) => {
    await paste(page, trace.graph);
    const n = Number(trace.graph.split(" ")[0]);
    await expect(page.locator(".node")).toHaveCount(n);
    await setDirected(page, trace.directed);
    await pickAlgorithm(page, name);
    await run(page).click();

    const seen = await walk(page, steps.length, structures);
    expect(
      seen.map(({ trace: shown, table }) =>
        mode.kind === "column"
          ? `${shown} | ${table.map(({ value }) => value).join(" ")}`
          : shown,
      ),
    ).toEqual(steps);

    // The table of the panel says the same as the canvas.
    for (const [k, { trace: shown, table }] of seen.entries()) {
      const at = `the table at step ${String(k + 1)}`;
      if (mode.kind === "none") {
        expect(table, at).toEqual([]);
        continue;
      }
      const nodes = (shown.split(" | ")[2] ?? "").split(" ");
      expect(
        table.map(({ state }) => state),
        at,
      ).toEqual(nodes.map(stateOfNode));
      if (mode.kind === "nodes") {
        expect(
          table.map(({ value }) => value),
          at,
        ).toEqual(
          nodes.map((node) =>
            node === "–" ? mode.noValue : node.replace(/[*✓]|:C\d+$/g, ""),
          ),
        );
      }
    }
    await expectSameAgain(page, seen, structures);
  });

  test(`${name} shows the same at any step of a longer run`, async ({
    page,
  }) => {
    test.slow();
    const { directed, dag, edges: m } = trace.long;
    // Three or more edges into most nodes, with weights that keep improving distances.
    const edges = Array.from({ length: m }, (_, i) => {
      const u = i % 20;
      const v = (u + 1 + 3 * Math.floor(i / 20)) % 20;
      const [from, to] = dag ? [Math.min(u, v), Math.max(u, v)] : [u, v];
      return [from + 1, to + 1, ((i * 37) % 23) + 1].join(" ");
    });
    await paste(page, [`20 ${String(m)}`, ...edges].join("\n"));
    await expect(page.locator(".node")).toHaveCount(20);
    await setDirected(page, directed);
    await pickAlgorithm(page, name);
    await run(page).click();
    const position = page.locator(".player-position");
    await expect(position).toContainText("Step 1 /");
    const total = Number((await position.textContent())?.split("/")[1]);
    expect(total).toBeGreaterThan(100);

    const seen = await walk(page, total, structures);
    await expectSameAgain(page, seen, structures);
  });
}

test("running an algorithm sends nothing about the graph", async ({
  page,
  baseURL,
}) => {
  await paste(page, "3 2\n1 2 48151\n2 3 62342");
  await expect(page.locator(".node")).toHaveCount(3);
  const requests: { url: string; method: string; body: string | null }[] = [];
  page.on("request", (request) => {
    requests.push({
      url: request.url(),
      method: request.method(),
      body: request.postData(),
    });
  });
  await pickAlgorithm(page, en.algo.dijkstra.name);
  await run(page).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await page.keyboard.press("End");
  await expect(page.locator(".step-box")).toContainText("3 of 3");
  await page.waitForLoadState("networkidle");

  // Only the app's own files: the script of the worker, at least.
  expect(requests.some(({ url }) => url.includes("worker"))).toBe(true);
  for (const { url, method, body } of requests) {
    expect(new URL(url).origin).toBe(new URL(baseURL ?? "").origin);
    expect(method).toBe("GET");
    expect(body).toBeNull();
    expect(url).not.toMatch(/48151|62342|[?#]/);
  }
});
