import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";
import { openApp } from "./support/app.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const flag = (page: Page, name: string) =>
  page.getByRole("switch", { name, exact: true });
/** The one in the panel; the banner on the canvas has another. */
const run = (page: Page) =>
  page.locator(".run-controls").getByRole("button", { name: en.player.run });
const position = (page: Page) => page.locator(".player-position");
const stepBox = (page: Page) => page.locator(".step-box");
const source = (page: Page) => page.getByLabel(en.algo.param.source);
const distances = (page: Page) =>
  page.locator(".node-table-value").allTextContents();

const PATH = "4 2\n1 2\n2 3";

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
});

test("runs BFS and goes through its steps with the buttons", async ({
  page,
}) => {
  await expect(button(page, en.player.next)).toBeDisabled();
  await paste(page, PATH);
  await expect(page.locator(".node")).toHaveCount(4);
  await run(page).click();

  await expect(position(page)).toHaveText("Step 1 / 12");
  await expect(stepBox(page)).toContainText("Start at 1");
  expect(await distances(page)).toEqual(["0", "∞", "∞", "∞"]);

  await button(page, en.player.next).click();
  await button(page, en.player.next).click();
  await expect(stepBox(page)).toContainText("Edge 1 → 2 reaches 2");
  await expect(page.locator('.pseudocode [aria-current="step"]')).toHaveText(
    en.algo.bfs.code.reach,
  );
  await expect(
    page.getByRole("region", { name: en.algo.ds.queue }).getByRole("listitem"),
  ).toHaveText(["2"]);
  await expect(page.locator(".node-table-state")).toHaveText([
    /current/,
    /reached/,
    "–",
    "–",
  ]);

  await button(page, en.player.last).click();
  await expect(stepBox(page)).toContainText("Nodes reached from 1: 3 of 4.");
  expect(await distances(page)).toEqual(["0", "1", "2", "∞"]);
  await button(page, en.player.previous).click();
  await expect(position(page)).toHaveText("Step 11 / 12");
  await button(page, en.player.first).click();
  await expect(stepBox(page)).toContainText("Start at 1");
});

test("the keys work after Run, but not while typing", async ({ page }) => {
  await run(page).click();
  await expect(position(page)).toHaveText("Step 1 / 32");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(position(page)).toHaveText("Step 2 / 32");
  await page.keyboard.press("End");
  await expect(position(page)).toHaveText("Step 32 / 32");
  await page.keyboard.press("Home");
  await expect(position(page)).toHaveText("Step 1 / 32");

  // Also when the focus is on the slider, one step and not two.
  await page.getByRole("slider").focus();
  await page.keyboard.press("ArrowRight");
  await expect(position(page)).toHaveText("Step 2 / 32");

  await box(page).click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("End");
  await expect(position(page)).toHaveText("Step 2 / 32");
});

test("Space plays and pauses, also after a click on another button", async ({
  page,
}) => {
  await page.getByLabel(en.player.speed).selectOption("4");
  await run(page).click();
  await expect(position(page)).toHaveText("Step 1 / 32");
  await button(page, en.player.next).click();
  await page.keyboard.press("Space");
  await expect(button(page, en.player.pause)).toBeVisible();
  await expect(position(page)).toHaveText("Step 5 / 32");
  await page.keyboard.press("Space");
  await expect(button(page, en.player.play)).toBeVisible();
  const paused = await position(page).textContent();
  await page.waitForTimeout(600);
  await expect(position(page)).toHaveText(paused ?? "");

  // With the focus on nothing.
  await page.getByRole("img").click({ position: { x: 30, y: 300 } });
  await page.keyboard.press("Space");
  await expect(button(page, en.player.pause)).toBeVisible();
});

test("starts from the picked node", async ({ page }) => {
  await paste(page, PATH);
  await expect(page.locator(".node")).toHaveCount(4);
  await source(page).selectOption("3");
  await run(page).click();
  await button(page, en.player.last).click();
  expect(await distances(page)).toEqual(["2", "1", "0", "∞"]);

  // Another node puts the old run away.
  await source(page).selectOption("4");
  await expect(position(page)).toHaveText(en.player.noSteps);
  await expect(stepBox(page)).toHaveText(en.player.intro);
});

test("an edit ends the run, moving a node does not", async ({ page }) => {
  await run(page).click();
  await expect(position(page)).toHaveText("Step 1 / 32");
  const node = await page.locator('[data-node="4"] .node-circle').boundingBox();
  if (node === null) throw new Error("no node");
  const [x, y] = [node.x + node.width / 2, node.y + node.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y + 40, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(
      async () =>
        (await page.locator('[data-node="4"] .node-circle').boundingBox())?.x,
    )
    .toBeCloseTo(node.x - 40, 0);
  await expect(position(page)).toHaveText("Step 1 / 32");

  await page.mouse.click(x - 40, y + 40);
  await page.keyboard.press("Delete");
  await expect(page.locator(".node")).toHaveCount(5);
  await expect(stepBox(page)).toHaveText(en.player.stale);
  await expect(button(page, en.player.play)).toBeDisabled();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".node")).toHaveCount(6);
  await expect(stepBox(page)).toHaveText(en.player.stale);

  await run(page).click();
  await expect(position(page)).toHaveText("Step 1 / 32");
});

test("an empty graph cannot run, and says why", async ({ page }) => {
  await box(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expect(page.locator(".node")).toHaveCount(0);
  await expect(run(page)).toBeDisabled();
  await expect(page.locator(".run-problem")).toHaveText(
    en.algo.problem.noNodes,
  );
});

test.describe(() => {
  // page.route cannot stop a request the service worker answers from its precache.
  test.use({ serviceWorkers: "block" });

  test("a run whose script does not load says so, and the next one works", async ({
    page,
  }) => {
    await page.route("**/*worker*", (route) => route.abort());
    await run(page).click();
    await expect(stepBox(page)).toHaveText(en.player.failed);
    await page.unroute("**/*worker*");
    await run(page).click();
    await expect(position(page)).toHaveText("Step 1 / 32");
  });
});

test("a run of over 100,000 events shows only its result", async ({ page }) => {
  // 2,000 nodes and 10,000 edges take 20–30 s in Firefox on CI, too close to the
  // default 30 s; slow() gives three times as long without changing what is checked.
  test.slow();
  const edges = Array.from({ length: 10_000 }, (_, i) => {
    const u = i % 2_000;
    const v = (u + 1 + 7 * Math.floor(i / 2_000)) % 2_000;
    return `${String(u + 1)} ${String(v + 1)}`;
  });
  await paste(page, ["2000 10000", ...edges].join("\n"));
  await expect(page.locator(".node")).toHaveCount(2_000, { timeout: 30_000 });
  await run(page).click();
  await expect(stepBox(page)).toContainText(en.player.truncated, {
    timeout: 30_000,
  });
  await expect(stepBox(page)).toContainText("2000 of 2000");
  await expect(button(page, en.player.play)).toBeDisabled();
});

test("runs DFS, with its times, stack and edge kinds", async ({ page }) => {
  await paste(page, "4 5\n1 2\n2 3\n3 1\n1 3\n4 3");
  await expect(page.locator(".node")).toHaveCount(4);
  await flag(page, en.input.directed).click();
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.dfs.name);
  await expect(page.locator(".pseudocode li")).toHaveText(
    Object.values(en.algo.dfs.code).map((line) => line.trim()),
  );

  await run(page).click();
  await expect(stepBox(page)).toContainText("Enter 1 at time 1.");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("region", { name: en.algo.ds.stack }).getByRole("listitem"),
  ).toHaveText(["3", "2", "1"]);

  await page.keyboard.press("End");
  await expect(page.locator(".edge-kinds div")).toHaveText([
    "Tree1→2, 2→3",
    "Back3→1",
    "Forward1→3",
  ]);
  await expect(page.locator(".node-value")).toHaveText(["1/6", "2/5", "3/4"]);
  expect(await distances(page)).toEqual([1, 6, 2, 5, 3, 4, "", ""].map(String));
});

test("runs Dijkstra to every node, or only to a target", async ({ page }) => {
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.dijkstra.name);
  const target = page.getByLabel(en.algo.param.target);
  await expect(target.locator("option:checked")).toHaveText(en.player.none);

  await run(page).click();
  await expect(stepBox(page)).toContainText("Start at 1");
  await expect(
    page
      .getByRole("region", { name: en.algo.ds.priorityQueue })
      .getByRole("listitem"),
  ).toHaveText(["(0, 1)"]);
  await page.keyboard.press("End");
  await expect(stepBox(page)).toContainText("Nodes reached from 1: 6 of 6.");
  expect(await distances(page)).toEqual(["0", "7", "9", "20", "20", "11"]);
  await expect(page.locator(".edge.run-selected")).toHaveCount(5);

  await target.selectOption("5");
  await run(page).click();
  await expect(stepBox(page)).toContainText("Start at 1");
  await page.keyboard.press("End");
  await expect(stepBox(page)).toContainText(
    "Shortest path from 1 to 5: 1 → 3 → 6 → 5, length 20.",
  );
  await expect(page.locator(".edge.run-selected")).toHaveCount(3);
});

test("Dijkstra refuses a negative edge, and notes a graph without weights", async ({
  page,
}) => {
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.dijkstra.name);
  await paste(page, "3 2\n1 2 4\n2 3 -1");
  await expect(page.locator(".node")).toHaveCount(3);
  await expect(run(page)).toBeDisabled();
  await expect(page.locator(".run-problem")).toHaveText(
    en.algo.problem.negative,
  );

  await paste(page, PATH);
  await expect(page.locator(".node")).toHaveCount(4);
  await run(page).click();
  await expect(stepBox(page)).toContainText(en.algo.warning.unweighted);
  await page.keyboard.press("End");
  expect(await distances(page)).toEqual(["0", "1", "2", "∞"]);
});

test("runs Kruskal, with its edges, sets and total", async ({ page }) => {
  const items = (name: string) =>
    page.getByRole("region", { name }).getByRole("listitem");
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.kruskal.name);
  await paste(page, "5 5\n1 2 4\n2 3 1\n1 3 2\n4 5 3\n5 5 0");
  await expect(page.locator(".node")).toHaveCount(5);
  // It has no parameters to pick.
  await expect(page.getByLabel(en.algo.param.source)).toHaveCount(0);

  await run(page).click();
  await expect(stepBox(page)).toContainText(en.algo.kruskal.step.init);
  await expect(stepBox(page)).toContainText(en.algo.warning.disconnected);
  await page.keyboard.press("ArrowRight");
  await expect(items(en.algo.ds.nextEdges)).toHaveText([
    "(0, 5–5)",
    "(1, 2–3)",
    "(2, 1–3)",
    "(3, 4–5)",
    "(4, 1–2)",
  ]);
  await page.keyboard.press("ArrowRight");
  await expect(stepBox(page)).toContainText("is a self-loop");
  await page.keyboard.press("ArrowRight");
  await expect(stepBox(page)).toContainText("Total: 1.");
  await expect(items(en.algo.ds.sets)).toHaveText([
    "{2, 3}",
    "{1}",
    "{4}",
    "{5}",
  ]);

  await page.keyboard.press("End");
  await expect(stepBox(page)).toContainText(
    "Minimum spanning forest found. Trees: 2. Edges: 3. Total weight: 6.",
  );
  await expect(items(en.algo.ds.sets)).toHaveText(["{4, 5}", "{1, 2, 3}"]);
  await expect(page.locator(".edge.run-selected")).toHaveCount(3);
  await expect(page.locator(".edge.run-rejected")).toHaveCount(2);

  await flag(page, en.input.directed).click();
  await expect(run(page)).toBeDisabled();
  await expect(page.locator(".run-problem")).toHaveText(
    en.algo.problem.needsUndirected,
  );
});

test("runs Prim from a start node, and again for the rest", async ({
  page,
}) => {
  const items = (name: string) =>
    page.getByRole("region", { name }).getByRole("listitem");
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.prim.name);
  await paste(page, "5 5\n1 2 4\n2 3 1\n1 3 2\n4 5 3\n5 5 0");
  await expect(page.locator(".node")).toHaveCount(5);
  await page.getByLabel(en.algo.param.start).selectOption("2");

  await run(page).click();
  await expect(stepBox(page)).toContainText("Start at 2");
  await expect(stepBox(page)).toContainText(en.algo.warning.disconnected);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".edge.run-examined")).toHaveCount(2);
  await expect(items(en.algo.ds.edgeHeap)).toHaveText(["(1, 2–3)", "(4, 2–1)"]);
  await page.keyboard.press("ArrowRight");
  await expect(stepBox(page)).toContainText("Total: 1.");
  await expect(items(en.algo.ds.inTree)).toHaveText(["3", "2"]);
  await expect(page.locator(".node-ring")).toHaveCount(2);

  await page.keyboard.press("End");
  await expect(stepBox(page)).toContainText(
    "Minimum spanning forest found. Trees: 2. Edges: 3. Total weight: 6.",
  );
  await expect(page.locator(".node-ring")).toHaveCount(5);
  await expect(page.locator(".edge.run-selected")).toHaveCount(3);
  await expect(page.locator(".edge.run-rejected")).toHaveCount(2);
});

test("shows the three steps before the current one, the latest first", async ({
  page,
}) => {
  const past = page
    .getByRole("list", { name: en.player.previousSteps })
    .getByRole("listitem");
  const height = async () =>
    (
      await page
        .getByRole("heading", { name: en.player.pseudocode })
        .boundingBox()
    )?.y;
  await paste(page, PATH);
  await expect(page.locator(".node")).toHaveCount(4);
  await expect(past).toHaveCount(0);

  await run(page).click();
  await expect(stepBox(page)).toContainText("Start at 1");
  await expect(past).toHaveCount(0);
  const start = await height();
  await page.keyboard.press("ArrowRight");
  await expect(past).toHaveText([/^1Start at 1/]);
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await expect(past).toHaveText([/^6/, /^5/, /^4/]);
  // What is below stays where it was.
  expect(await height()).toBe(start);

  await page.keyboard.press("ArrowLeft");
  await expect(past).toHaveText([/^5/, /^4/, /^3/]);
  await page.keyboard.press("Home");
  await expect(past).toHaveCount(0);

  await flag(page, en.input.directed).click();
  await expect(stepBox(page)).toHaveText(en.player.stale);
  await expect(
    page.getByRole("list", { name: en.player.previousSteps }),
  ).toHaveCount(0);
});

test("runs the topological sort, to an order or to a cycle", async ({
  page,
}) => {
  const items = (name: string) =>
    page.getByRole("region", { name }).getByRole("listitem");
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.topo.name);
  await paste(page, "4 4\n3 1\n3 2\n1 2\n2 4");
  await expect(page.locator(".node")).toHaveCount(4);
  await expect(run(page)).toBeDisabled();
  await expect(page.locator(".run-problem")).toHaveText(
    en.algo.problem.needsDirected,
  );

  await flag(page, en.input.directed).click();
  await run(page).click();
  await expect(stepBox(page)).toContainText(en.algo.topo.step.count);
  await page.keyboard.press("ArrowRight");
  await expect(items(en.algo.ds.queue)).toHaveText(["3"]);
  await page.keyboard.press("End");
  await expect(stepBox(page)).toContainText("Topological order found.");
  await expect(items(en.algo.ds.order)).toHaveText(["3", "1", "2", "4"]);
  await expect(page.locator(".node-value")).toHaveText(["2", "3", "1", "4"]);

  await paste(page, "4 4\n3 1\n1 2\n2 4\n4 1");
  await expect(stepBox(page)).toHaveText(en.player.stale);
  await run(page).click();
  await expect(stepBox(page)).toContainText(en.algo.topo.step.count);
  await page.keyboard.press("End");
  await expect(stepBox(page)).toContainText("the cycle 1 → 2 → 4 → 1.");
  await expect(page.locator(".edge.run-selected")).toHaveCount(3);
  await expect(page.locator(".node-halo")).toHaveCount(3);
});

test("runs SCC, with its components and the edges between them", async ({
  page,
}) => {
  const items = (name: string) =>
    page.getByRole("region", { name, exact: true }).getByRole("listitem");
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.scc.name);
  await paste(page, "5 6\n1 2\n2 1\n2 3\n3 4\n4 3\n5 5");
  await expect(page.locator(".node")).toHaveCount(5);
  await flag(page, en.input.directed).click();

  await run(page).click();
  await expect(stepBox(page)).toContainText("Enter 1");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(items(en.algo.ds.stack)).toHaveText(["2", "1"]);
  await page.keyboard.press("End");
  await expect(stepBox(page)).toContainText(
    "Strongly connected components: 3.",
  );
  await expect(items(en.algo.ds.components)).toHaveText([
    "C1 {3, 4}",
    "C2 {1, 2}",
    "C3 {5}",
  ]);
  await expect(items(en.algo.ds.condensation)).toHaveText(["C2 → C1"]);
  await expect(page.locator(".edge.run-selected")).toHaveCount(5);
  await expect(page.locator(".edge.run-rejected")).toHaveCount(1);
});
