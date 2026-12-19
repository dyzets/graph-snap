import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { canvasContrast } from "./support/contrast.ts";
import { box, paste } from "./support/text-box.ts";
import { openApp } from "./support/app.ts";

// Spec 8.1, WCAG AA: every text drawn in the canvas has at least 4.5:1 against what it is
// drawn on, in every display state of spec 3.3 and in both themes. All canvas text is
// 13–15 px, so the 4.5:1 of normal text applies.

const AA = 4.5;

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function runTo(page: Page, algorithm: string, step: "middle" | "last") {
  await page
    .getByRole("combobox", { name: en.player.algorithm })
    .selectOption(algorithm);
  await page
    .locator(".run-controls")
    .getByRole("button", { name: en.player.run })
    .click();
  await expect(page.locator(".player-position")).toContainText("Step 1");
  if (step === "last") await button(page, en.player.last).click();
  else for (let i = 0; i < 8; i++) await button(page, en.player.next).click();
}

/** Every canvas text, and those below AA. */
async function expectReadable(page: Page, kinds: readonly string[]) {
  const all = await canvasContrast(page);
  // The state must really be on screen, or the check proves nothing.
  for (const kind of kinds) {
    expect(all.map(({ text }) => text.split(" ")[0])).toContain(kind);
  }
  expect(all.filter(({ ratio }) => ratio < AA)).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test.beforeEach(async ({ page }) => {
      await openApp(page);
      await expect(box(page)).toBeVisible();
      await expect(page.locator(".graph-canvas .node")).toHaveCount(6);
    });

    test("labels and weights of a graph at rest, one node selected", async ({
      page,
    }) => {
      const at = await page
        .locator('[data-node="0"] .node-circle')
        .boundingBox();
      if (at === null) throw new Error("node 1 is not visible");
      await page.keyboard.down("Shift");
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await page.keyboard.up("Shift");
      await expect(page.locator(".node.selected")).toHaveCount(1);
      await expectReadable(page, ["node-label", "edge-weight"]);
    });

    test("labels on nodes of every swatch color", async ({ page }) => {
      const swatches = page.locator(".style-swatch:not(.style-custom)");
      for (let id = 0; id < 6; id++) {
        const at = await page
          .locator(`[data-node="${String(id)}"] .node-circle`)
          .boundingBox();
        if (at === null) throw new Error("the node is not visible");
        await page.keyboard.down("Shift");
        await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
        await page.keyboard.up("Shift");
        await swatches.nth(id).click();
      }
      await expectReadable(page, ["node-label"]);
      await swatches.nth(6).click();
      await expectReadable(page, ["node-label"]);
      await swatches.nth(7).click();
      await expectReadable(page, ["node-label"]);
    });

    test("current, reached and finished nodes with their distances", async ({
      page,
    }) => {
      await runTo(page, en.algo.dijkstra.name, "middle");
      await expect(page.locator(".node.run-current")).toHaveCount(1);
      await expect(page.locator(".node.run-finished")).not.toHaveCount(0);
      await expectReadable(page, ["node-label", "node-value", "edge-weight"]);
      await button(page, en.player.last).click();
      await expectReadable(page, ["node-label", "node-value", "edge-weight"]);
    });

    test("taken and rejected edges of a spanning tree", async ({ page }) => {
      await runTo(page, en.algo.kruskal.name, "last");
      await expect(page.locator(".edge.run-rejected")).not.toHaveCount(0);
      await expectReadable(page, ["node-label", "edge-weight"]);
    });

    test("every component color, with its name", async ({ page }) => {
      // A path one way only: each node is a component of its own. Twelve of them: the
      // ten fixed colors and two generated ones, all different.
      const n = 12;
      const edges = Array.from(
        { length: n - 1 },
        (_, i) => `${String(i + 1)} ${String(i + 2)}`,
      );
      await paste(page, [`${String(n)} ${String(n - 1)}`, ...edges].join("\n"));
      await expect(page.locator(".graph-canvas .node")).toHaveCount(n);
      await page.getByRole("switch", { name: en.input.directed }).click();
      await runTo(page, en.algo.scc.name, "last");
      await expect(page.locator(".node.run-finished.component")).toHaveCount(n);
      // Polled: the fills fade in from the panel color.
      await expect
        .poll(async () => {
          const fills = await page
            .locator(".node.component .node-circle")
            .evaluateAll((circles) =>
              circles.map((c) => getComputedStyle(c).fill),
            );
          return new Set(fills).size;
        })
        .toBe(n);
      await expectReadable(page, ["node-label", "node-value"]);
    });
  });
}
