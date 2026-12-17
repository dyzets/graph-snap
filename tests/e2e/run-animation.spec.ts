import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";

/** Starts to count the animations and transitions on the canvas and in the panel. */
const count = (page: Page) =>
  page.evaluate(() => {
    document.body.dataset["moves"] = "0";
    for (const type of ["animationstart", "transitionrun"]) {
      document.addEventListener(type, ({ target }) => {
        if (!(target instanceof Element)) return;
        if (target.closest(".graph-canvas, .step-history") === null) return;
        const { dataset } = document.body;
        dataset["moves"] = String(Number(dataset["moves"]) + 1);
      });
    }
  });
const moves = (page: Page) =>
  page.evaluate(() => Number(document.body.dataset["moves"]));

async function runTwoSteps(page: Page): Promise<void> {
  await page
    .locator(".run-controls")
    .getByRole("button", { name: en.player.run })
    .click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  for (const k of [2, 3]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".player-position")).toContainText(
      `Step ${String(k)} /`,
    );
  }
}

test("a step flows into the next one, and settles before the one after", async ({
  page,
}) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
  await count(page);
  await runTwoSteps(page);
  await expect.poll(() => moves(page)).toBeGreaterThan(0);

  // At the highest speed a step lasts 250 ms.
  const longest = await page.evaluate(() =>
    Math.max(
      0,
      ...document.getAnimations().map((animation) => {
        const end = animation.effect?.getComputedTiming().endTime;
        return typeof end === "number" ? end : Infinity;
      }),
    ),
  );
  expect(longest).toBeLessThan(250);
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().length))
    .toBe(0);
});

test("nothing moves for users who ask for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect(box(page)).toBeVisible();
  await count(page);
  await runTwoSteps(page);
  await page.waitForTimeout(300);
  expect(await moves(page)).toBe(0);
});

test("a graph too large to stay smooth shows its steps at once", async ({
  page,
}) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
  const edges = Array.from({ length: 1_200 }, (_, i) =>
    [(i % 100) + 1, ((i * 7 + 3) % 100) + 1].join(" "),
  );
  await paste(page, ["100 1200", ...edges].join("\n"));
  await expect(page.locator(".node")).toHaveCount(100);
  await runTwoSteps(page);
  await expect(page.locator(".graph-canvas")).not.toHaveClass(/animated/);
});
