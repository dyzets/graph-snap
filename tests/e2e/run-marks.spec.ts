import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const flag = (page: Page, name: string) =>
  page.getByRole("switch", { name, exact: true });
const legend = (page: Page) => page.locator(".legend");
const marked = (page: Page) =>
  page.locator('.node[class*="run-"], .edge[class*="run-"], .node-value');

/** How nodes and edges look, in order, apart from their color. */
const looks = (page: Page) =>
  page.evaluate(() => {
    const line = (element: Element | null) => {
      if (element === null) return "";
      const { strokeWidth, strokeDasharray } = getComputedStyle(element);
      return `${strokeWidth} ${strokeDasharray === "none" ? "solid" : "dashed"}`;
    };
    const all = (selector: string) => [...document.querySelectorAll(selector)];
    return {
      nodes: all(".graph-canvas .node").map((node) =>
        [
          line(node.querySelector(".node-circle")),
          node.querySelector(".node-ring") && "ring",
          node.querySelector(".node-halo") && "halo",
          node.querySelector(".node-value")?.textContent,
        ]
          .filter((part) => typeof part === "string")
          .join(", "),
      ),
      edges: all(".graph-canvas .edge-line").map(line),
    };
  });

// These tests read the final look of a step, not a moment on the way there.
test.use({ contextOptions: { reducedMotion: "reduce" } });

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
});

test("marks nodes and edges at every step, without relying on color", async ({
  page,
}) => {
  await paste(page, "4 4\n1 2\n1 3\n2 3\n3 4");
  await expect(page.locator(".node")).toHaveCount(4);
  await expect(marked(page)).toHaveCount(0);
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");

  // Node 2 looks at 2 → 3, which was already reached.
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowRight");
  await expect(page.locator(".step-box")).toContainText("Edge 2 → 3");
  expect(await looks(page)).toEqual({
    nodes: [
      "2px solid, ring, 0",
      "3.5px solid, halo, 1",
      "2px solid, 1",
      "1.5px solid",
    ],
    edges: ["4.5px solid", "4.5px solid", "3.5px dashed", "2px solid"],
  });

  await page.keyboard.press("End");
  expect(await looks(page)).toEqual({
    nodes: ["0", "1", "1", "2"].map((d) => `2px solid, ring, ${d}`),
    edges: ["4.5px solid", "4.5px solid", "1.5px dashed", "4.5px solid"],
  });

  await page.keyboard.press("Home");
  await expect(marked(page)).toHaveCount(2);
});

test("an edit takes the marks away, and the banner runs again", async ({
  page,
}) => {
  const banner = page.locator(".stale-banner");
  await button(page, en.player.run).click();
  await expect(legend(page)).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.locator(".node-value")).toHaveCount(6);

  await flag(page, en.input.directed).click();
  await expect(marked(page)).toHaveCount(0);
  await expect(legend(page)).toBeHidden();
  await expect(banner).toContainText(en.player.stale);
  await banner.getByRole("button").click();
  await expect(banner).toBeHidden();
  await expect(page.locator(".node-halo, .node-value")).toHaveCount(1);
});

test("the legend starts folded on small windows and stays as it was left", async ({
  page,
}) => {
  const entry = page.getByText(en.legend.finished);
  await button(page, en.player.run).click();
  await expect(legend(page)).toBeVisible();
  await expect(entry).toBeHidden();
  await page.getByText(en.legend.heading).click();
  await expect(entry).toBeVisible();
  await flag(page, en.input.directed).click();
  await button(page, en.player.run).first().click();
  await expect(entry).toBeVisible();
});

test("components have a color and a name of their own, in both themes", async ({
  page,
}) => {
  await paste(page, "5 6\n1 2\n2 1\n2 3\n3 4\n4 3\n5 5");
  await expect(page.locator(".node")).toHaveCount(5);
  await flag(page, en.input.directed).click();
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(en.algo.scc.name);
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await expect(page.locator(".node-component")).toHaveCount(0);
  await page.keyboard.press("End");
  await expect(page.locator(".node-component")).toHaveText([
    "C2",
    "C2",
    "C1",
    "C1",
    "C3",
  ]);
  await expect(legend(page)).toContainText(en.legend.component);

  const fills = () =>
    page
      .locator(".node-circle")
      .evaluateAll((all) => all.map((node) => getComputedStyle(node).fill));
  for (const theme of [en.header.toDark, en.header.toLight]) {
    const colors = await fills();
    expect(new Set(colors).size).toBe(3);
    expect(colors[0]).toBe(colors[1]);
    expect(colors[2]).toBe(colors[3]);
    await button(page, theme).click();
    await expect.poll(fills).not.toEqual(colors);
  }
});

test("a run that is too long marks its tree", async ({ page }) => {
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
  await button(page, en.player.run).click();
  await expect(page.locator(".edge.run-selected")).toHaveCount(1_999, {
    timeout: 30_000,
  });
});
