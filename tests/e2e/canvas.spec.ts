import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { openApp } from "./support/app.ts";

const KEY = "graph-snap:graph";

/** Opens the page with a graph already saved, as on a later visit. */
async function openWith(page: Page, saved: string): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    },
    [KEY, saved] as const,
  );
  await openApp(page);
}

const nodePositions = (page: Page) =>
  page
    .locator(".node")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("transform")));

test("the first visit shows the sample graph", async ({ page }) => {
  await openApp(page);
  await expect(
    page.getByRole("img", { name: "Graph with 6 nodes and 9 edges" }),
  ).toBeVisible();
  await expect(page.locator(".node")).toHaveText([
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
  ]);
  await expect(page.locator(".edge-weight")).toHaveText(
    "7 9 14 10 15 11 2 6 9".split(" "),
  );
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("a graph without positions is laid out, saved and opened again as it was", async ({
  page,
}) => {
  const path = {
    v: 1,
    directed: false,
    weighted: false,
    indexBase: 1,
    n: 4,
    edges: [
      [0, 1, null],
      [1, 2, null],
      [2, 3, null],
    ],
  };
  await openWith(page, JSON.stringify(path));
  await expect(page.locator(".node")).toHaveCount(4);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), KEY))
    .toContain('"pos"');
  await expect(page.getByRole("contentinfo")).toContainText(
    `4 nodes · 3 edges · ${en.autosave.status.saved}`,
  );

  const before = await nodePositions(page);
  expect(new Set(before).size).toBe(4);
  await page.reload();
  await expect(page.locator(".node")).toHaveCount(4);
  expect(await nodePositions(page)).toEqual(before);
});

test("draws arrows, parallel edges, self-loops and custom styles inside the canvas", async ({
  page,
}) => {
  await openWith(
    page,
    JSON.stringify({
      v: 1,
      directed: true,
      weighted: true,
      indexBase: 0,
      n: 3,
      edges: [
        [0, 1, 1],
        [1, 0, 2],
        [1, 2, 3, "#B4500A"],
        [1, 2, -4.5],
        [2, 2, 6],
      ],
      pos: [
        [0, 0, 0],
        [3000, 0, 0],
        [3000, 2000, 1],
      ],
      labels: ["S", null, null],
    }),
  );
  await expect(page.locator(".node")).toHaveText(["S", "1", "2"]);
  await expect(page.locator(".edge-arrow")).toHaveCount(5);
  await expect(page.locator('[data-edge="2"] .edge-line')).toHaveCSS(
    "stroke",
    "rgb(180, 80, 10)",
  );

  const canvas = await page.getByRole("img").boundingBox();
  if (canvas === null) throw new Error("no canvas");
  for (const node of await page.locator(".node").all()) {
    const box = await node.boundingBox();
    if (box === null) throw new Error("no node");
    expect(box.x).toBeGreaterThanOrEqual(canvas.x);
    expect(box.y).toBeGreaterThanOrEqual(canvas.y);
    expect(box.x + box.width).toBeLessThanOrEqual(canvas.x + canvas.width);
    expect(box.y + box.height).toBeLessThanOrEqual(canvas.y + canvas.height);
  }
});

test("corrupt saved data opens the sample graph with a notice", async ({
  page,
}) => {
  await openWith(page, "{oops");
  await expect(page.getByRole("status")).toHaveText(en.autosave.error.corrupt);
  await expect(page.locator(".node")).toHaveCount(6);
});
