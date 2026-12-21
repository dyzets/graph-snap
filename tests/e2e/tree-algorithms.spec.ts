import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";
import { openApp } from "./support/app.ts";

// Spec section 9, M5: a tree from a parent list, LCA run to its end, and the path on the
// canvas; a graph that is not a tree keeps Run disabled with the reason of D70.

const run = (page: Page) =>
  page.locator(".run-controls").getByRole("button", { name: en.player.run });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const stepBox = (page: Page) => page.locator(".step-box");
const dialog = (page: Page) => page.locator(".import-dialog");
const algorithm = (page: Page) =>
  page.getByRole("combobox", { name: en.player.algorithm });

/** Root-marked and 0-based (D54): 1 and 2 below 0, 3 and 4 below 1, 5 below 2. */
const PARENTS = "-1 0 0 1 1 2";

async function importParents(page: Page): Promise<void> {
  await page.getByRole("button", { name: en.header.importFrom }).click();
  await page
    .getByRole("menuitem", { name: en.importers.parentList.name })
    .click();
  await dialog(page)
    .getByRole("textbox", { name: en.import.paste })
    .fill(PARENTS);
  await dialog(page).getByRole("button", { name: en.import.submit }).click();
  await page
    .locator(".draft-bar")
    .getByRole("button", { name: en.import.draft.use })
    .click();
  await expect(page.locator(".graph-canvas .node")).toHaveCount(6);
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
});

test("runs LCA on an imported parent list and shows the path", async ({
  page,
}) => {
  await importParents(page);
  await algorithm(page).selectOption(en.algo.lca.name);
  await page.getByLabel(en.algo.param.root).selectOption("0");
  await page.getByLabel(en.algo.param.u).selectOption("4");
  await page.getByLabel(en.algo.param.v).selectOption("5");
  await run(page).click();

  await expect(stepBox(page)).toContainText("Start the BFS at the root 0");
  await button(page, en.player.last).click();
  await expect(stepBox(page)).toContainText(
    "The LCA of 4 and 5 is 0. The path between them has 4 edges.",
  );
  // 4–1–0–2–5 is chosen; depths are the labels.
  await expect(page.locator(".edge.run-selected")).toHaveCount(4);
  await expect(page.locator(".node-value")).toHaveText([
    "0",
    "1",
    "1",
    "2",
    "2",
    "2",
  ]);

  await button(page, en.player.first).click();
  await expect(stepBox(page)).toContainText("Start the BFS at the root 0");
  await expect(page.locator(".edge.run-selected")).toHaveCount(0);
});

test("a graph that is not a tree disables Run with the reason", async ({
  page,
}) => {
  await paste(page, "3 3\n1 2\n2 3\n3 1");
  await algorithm(page).selectOption(en.algo.eulerTour.name);
  await expect(run(page)).toBeDisabled();
  await expect(page.locator(".run-problem")).toHaveText(
    en.algo.problem.treeCycle,
  );

  await paste(page, "4 2\n1 2\n2 3");
  await expect(page.locator(".run-problem")).toHaveText(
    en.algo.problem.treeDisconnected,
  );

  await paste(page, "3 2\n1 2\n2 3");
  await expect(run(page)).toBeEnabled();
});

test("the picker groups algorithms by category (D81)", async ({ page }) => {
  const groups = algorithm(page).locator("optgroup");
  await expect(groups).toHaveCount(6);
  expect(
    await groups.evaluateAll((all) => all.map((g) => g.getAttribute("label"))),
  ).toEqual([
    en.algo.category.traversal,
    en.algo.category.shortestPath,
    en.algo.category.order,
    en.algo.category.connectivity,
    en.algo.category.spanningTree,
    en.algo.category.tree,
  ]);
  await expect(groups.last().locator("option")).toHaveText([
    en.algo.eulerTour.name,
    en.algo.eulerTourN.name,
    en.algo.lca.name,
    en.algo.diameter.name,
    en.algo.centroid.name,
    en.algo.centroidDecomposition.name,
    en.algo.hld.name,
  ]);
});
