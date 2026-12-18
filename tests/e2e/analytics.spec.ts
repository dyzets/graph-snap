import { expect, type Page, type Route, test } from "@playwright/test";
import directed from "../fixtures/share-links/v1-directed-without-positions.json" with { type: "json" };
import en from "../../src/i18n/en.json" with { type: "json" };
import { ANALYTICS_HOST } from "../../src/ui/analytics.ts";
import { E2E_GOATCOUNTER_CODE } from "./support/analytics.ts";
import { box, paste } from "./support/text-box.ts";

// D28, D58, spec 8.1: analytics sends only the path and the event name, and nothing while
// the address holds a graph. It only sends on the deployed host, so the app is served
// under that host here, and GoatCounter is answered here too: nothing leaves the machine.

const SITE = `https://${ANALYTICS_HOST}/graph-snap/`;
const COUNTER = `https://${E2E_GOATCOUNTER_CODE}.goatcounter.com/count`;

// Served pages would be cached by the service worker, outside these routes.
test.use({ serviceWorkers: "block" });

interface Counted {
  readonly path: string | null;
  readonly event: boolean;
  readonly url: string;
}

const counted = (page: Page) => page.waitForTimeout(300).then(() => undefined);

test("counts the visit once the link is answered, and each run by name only", async ({
  context,
  baseURL,
}) => {
  const beacons: Counted[] = [];
  const elsewhere: string[] = [];
  await context.route(`${SITE}**`, async (route: Route) => {
    const request = route.request();
    const url = request.url().replace(SITE, baseURL ?? "");
    // Firefox would keep the deployed host here, which the preview server refuses (403).
    const headers = Object.fromEntries(
      Object.entries(await request.allHeaders()).filter(
        ([name]) => name.toLowerCase() !== "host",
      ),
    );
    await route.fulfill({ response: await route.fetch({ url, headers }) });
  });
  await context.route(`${COUNTER}**`, async (route: Route) => {
    const url = new URL(route.request().url());
    beacons.push({
      path: url.searchParams.get("p"),
      event: url.searchParams.get("e") === "true",
      url: url.href,
    });
    await route.fulfill({ status: 204 });
  });
  context.on("request", (request) => {
    const { href } = new URL(request.url());
    if (!href.startsWith(SITE) && !href.startsWith(COUNTER))
      elsewhere.push(href);
  });

  // A graph of the user's own, so that opening a link asks first.
  const page = await context.newPage();
  await page.goto(SITE);
  await expect(box(page)).toBeVisible();
  await paste(page, "3 2\n1 2\n2 3");
  await expect(page.locator(".node")).toHaveCount(3);
  await expect(page.getByRole("contentinfo")).toContainText(
    en.autosave.status.saved,
  );
  await expect.poll(() => beacons.length).toBe(1);

  const visit = await context.newPage();
  await visit.goto(`${SITE}${directed.hash}`);
  const dialog = visit.getByRole("dialog", { name: en.share.replace.heading });
  await expect(dialog).toBeVisible();
  // The link's graph is in the address: nothing may be sent yet.
  await counted(visit);
  expect(beacons).toHaveLength(1);

  await visit
    .getByRole("button", { name: en.share.replace.keep, exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect(new URL(visit.url()).hash).toBe("");
  await expect.poll(() => beacons.length).toBe(2);

  await visit
    .locator(".run-controls")
    .getByRole("button", { name: en.player.run })
    .click();
  await expect(visit.locator(".player-position")).toContainText("Step 1");
  await expect.poll(() => beacons.length).toBe(3);

  expect(beacons.map(({ path, event }) => ({ path, event }))).toEqual([
    { path: "/graph-snap/", event: false },
    { path: "/graph-snap/", event: false },
    { path: "run:bfs", event: true },
  ]);
  for (const { url } of beacons) {
    expect([...new URL(url).searchParams.keys()]).toEqual(
      url.includes("e=true") ? ["p", "e"] : ["p"],
    );
    expect(url).not.toContain(directed.hash.slice(3, 20));
  }
  expect(elsewhere).toEqual([]);
});
