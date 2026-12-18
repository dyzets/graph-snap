import { expect, type Page, test } from "@playwright/test";
import weighted from "../fixtures/share-links/v1-weighted-with-positions.json" with { type: "json" };
import directed from "../fixtures/share-links/v1-directed-without-positions.json" with { type: "json" };
import en from "../../src/i18n/en.json" with { type: "json" };
import { lastCopied, watchCopies } from "./support/clipboard.ts";
import { box, expectText, paste } from "./support/text-box.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: en.share.replace.heading });
const notice = (page: Page) => page.locator(".app-notice");
const DIRECTED_TEXT = "4 5\n0 1\n1 0\n1 1\n1 2\n1 2";

/** Where the nodes are inside the drawing, apart from zoom and pan. */
const positions = (page: Page) =>
  page
    .locator(".node")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("transform")),
    );
const saved = (page: Page) =>
  expect(page.getByRole("contentinfo")).toContainText(en.autosave.status.saved);

/** A page with a graph of the user's own. */
async function withOwnGraph(page: Page): Promise<void> {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
  await paste(page, "3 2\n1 2\n2 3");
  await expect(page.locator(".node")).toHaveCount(3);
  await expect(page.getByRole("contentinfo")).toContainText(
    en.autosave.status.pending,
  );
  await saved(page);
}

test("a copied link opens the same graph on another machine", async ({
  page,
  context,
  browser,
  browserName,
  baseURL,
}) => {
  await watchCopies(page, context, browserName);
  await withOwnGraph(page);
  await button(page, en.share.button).click();
  await expect(button(page, en.share.copied)).toBeVisible();
  const url = (await lastCopied(page)) ?? "";
  expect(url.startsWith(`${baseURL ?? ""}#g=`)).toBe(true);
  await expect(button(page, en.share.button)).toBeVisible();
  await expect(notice(page)).toBeHidden();

  const other = await browser.newContext();
  const theirs = await other.newPage();
  await theirs.goto(url);
  await expectText(theirs, "3 2\n1 2\n2 3");
  // Nothing to ask about on a first visit.
  await expect(dialog(theirs)).toBeHidden();
  expect(theirs.url()).toBe(baseURL);
  const rounded = (await positions(page)).map((at) =>
    at?.replace(/-?[\d.]+/g, (x) => String(Math.round(Number(x)) + 0)),
  );
  expect(await positions(theirs)).toEqual(rounded);

  await theirs.reload();
  await expectText(theirs, "3 2\n1 2\n2 3");
  await other.close();
});

test("a link keeps the sender's arrangement, also when it replaces a graph", async ({
  page,
}) => {
  await withOwnGraph(page);
  // The page is open already, so only the hash changes.
  await page.goto(`./${weighted.hash}`);
  await expect(dialog(page)).toContainText("6 nodes and 9 edges");
  await button(page, en.share.replace.replace).click();
  await expect(page.locator(".node")).toHaveCount(6);
  expect(new URL(page.url()).hash).toBe("");
  await page.waitForTimeout(300);
  expect(await positions(page)).toEqual(
    weighted.positions.map(
      ({ x, y }) => `translate(${String(x)} ${String(y)})`,
    ),
  );

  await page.keyboard.press("ControlOrMeta+z");
  await expectText(page, "3 2\n1 2\n2 3");
});

test("asks on a fresh page too, and keeps the current graph", async ({
  page,
  context,
}) => {
  await withOwnGraph(page);
  for (const answer of ["button", "Escape"]) {
    const visit = await context.newPage();
    await visit.goto(`./${directed.hash}`);
    await expect(dialog(visit)).toBeVisible();
    if (answer === "button") await button(visit, en.share.replace.keep).click();
    else await visit.keyboard.press("Escape");
    await expect(dialog(visit)).toBeHidden();
    await expectText(visit, "3 2\n1 2\n2 3");
    expect(new URL(visit.url()).hash).toBe("");
    await visit.reload();
    await expect(box(visit)).toBeVisible();
    await expect(dialog(visit)).toBeHidden();
    await visit.close();
  }
});

test("does not ask about the graph that is already open", async ({ page }) => {
  await page.goto(`./${directed.hash}`);
  await expectText(page, DIRECTED_TEXT);
  await saved(page);
  await page.goto(`./${directed.hash}`);
  await expect.poll(() => new URL(page.url()).hash).toBe("");
  await expect(dialog(page)).toBeHidden();
});

test("says why a broken link does not open, and keeps the graph", async ({
  page,
}) => {
  await withOwnGraph(page);
  await page.goto(`./${weighted.hash.slice(0, -30)}`);
  await expect(notice(page)).toContainText(en.share.error.unreadable);
  await expectText(page, "3 2\n1 2\n2 3");
  expect(new URL(page.url()).hash).toBe("");
});

test("a large graph leaves its positions out, and says so", async ({
  page,
  context,
  browserName,
}) => {
  await watchCopies(page, context, browserName);
  await page.goto("./");
  await expect(box(page)).toBeVisible();
  const edges = Array.from({ length: 899 }, (_, i) =>
    [((i * 31) % 900) + 1, ((i * 17 + 5) % 900) + 1].join(" "),
  );
  await paste(page, ["900 899", ...edges].join("\n"));
  await expect(page.locator(".node")).toHaveCount(900);
  await button(page, en.share.button).click();
  await expect(notice(page)).toContainText(en.share.withoutPositions);
});

test("without permission to copy, the link is put in the address bar", async ({
  page,
}) => {
  await withOwnGraph(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await button(page, en.share.button).click();
  await expect(notice(page)).toContainText(en.share.notCopied);
  expect(new URL(page.url()).hash).toMatch(/^#g=/);
  await page.reload();
  await expectText(page, "3 2\n1 2\n2 3");
  await expect(dialog(page)).toBeHidden();
});

// Spec 8.1, privacy.
test("opening a link and running an algorithm sends nothing about the graph", async ({
  page,
  baseURL,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    requests.push(request.url());
    expect(request.method()).toBe("GET");
    expect(request.postData()).toBeNull();
    expect(request.headers()["referer"] ?? "").not.toContain("#");
  });
  await page.goto(`./${weighted.hash}`);
  await expect(page.locator(".node")).toHaveCount(6);
  await page
    .locator(".run-controls")
    .getByRole("button", { name: en.player.run })
    .click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await page.waitForLoadState("networkidle");

  expect(requests.length).toBeGreaterThan(1);
  for (const [i, url] of requests.entries()) {
    expect(new URL(url).origin).toBe(new URL(baseURL ?? "").origin);
    // Playwright shows the hash of the page itself; browsers never send it.
    if (i > 0) expect(url).not.toContain("#");
    expect(new URL(url).search).toBe("");
  }
});
