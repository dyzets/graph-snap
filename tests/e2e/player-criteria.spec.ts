import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";

// Spec section 10: the player goes forward, back and to any step, and pseudocode and data
// structures match at every step.

/** Directed. A worse edge first, a self-loop, an edge back, and a node out of reach. */
const GRAPH = "5 7\n1 2 4\n1 3 1\n3 2 2\n2 2 5\n2 4 1\n2 1 3\n5 4 2";

/**
 * Worked out by hand from the pseudocode, not copied from the app. A row is one step:
 * the pseudocode line, counted from 1 | the queue or stack | the nodes 1 to 5, with their
 * value, * for the current one and ✓ for finished ones | the edges in the order of the
 * text, as e(xamined), s(elected), r(ejected) or -.
 */
const TRACES = [
  {
    name: en.algo.bfs.name,
    structure: en.algo.ds.queue,
    noValue: "∞",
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
    structure: en.algo.ds.stack,
    noValue: "/",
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
    structure: en.algo.ds.priorityQueue,
    noValue: "∞",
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
];

const pickAlgorithm = (page: Page, name: string) =>
  page.getByRole("combobox", { name: en.player.algorithm }).selectOption(name);
const run = (page: Page) =>
  page.locator(".run-controls").getByRole("button", { name: en.player.run });

/** Everything the page shows of one step, read at one moment. */
const readStep = (page: Page, structure: string) =>
  page.evaluate((name) => {
    const all = (selector: string, root: ParentNode = document) => [
      ...root.querySelectorAll(selector),
    ];
    const texts = (selector: string, root?: ParentNode) =>
      all(selector, root).map((element) => element.textContent);
    const line = all(".pseudocode li").findIndex((row) =>
      row.hasAttribute("aria-current"),
    );
    const items = all("section[aria-label]")
      .filter((section) => section.getAttribute("aria-label") === name)
      .flatMap((section) => texts("li", section));
    const nodes = all(".graph-canvas .node").map((node) => {
      const value = node.querySelector(".node-value")?.textContent ?? "–";
      const current = node.querySelector(".node-halo") === null ? "" : "*";
      const finished = node.querySelector(".node-ring") === null ? "" : "✓";
      return value + current + finished;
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
        items.join(" "),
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
  }, structure);
type Step = Awaited<ReturnType<typeof readStep>>;

const expectPosition = (page: Page, step: number, steps: number) =>
  expect(page.locator(".player-position")).toHaveText(
    `Step ${String(step + 1)} / ${String(steps)}`,
  );

/** Plays to the end by key, and returns what every step showed. */
async function walk(
  page: Page,
  steps: number,
  structure: string,
): Promise<Step[]> {
  const seen: Step[] = [];
  for (let k = 0; k < steps; k++) {
    if (k > 0) await page.keyboard.press("ArrowRight");
    await expectPosition(page, k, steps);
    seen.push(await readStep(page, structure));
  }
  return seen;
}

/** Back by key to the start, then to steps far apart with the slider. */
async function expectSameAgain(
  page: Page,
  seen: readonly Step[],
  structure: string,
): Promise<void> {
  const steps = seen.length;
  const expectStep = async (k: number, how: string) => {
    await expectPosition(page, k, steps);
    expect(
      await readStep(page, structure),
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

for (const { name, structure, noValue, steps } of TRACES) {
  test(`${name} shows the steps worked out by hand, in any order`, async ({
    page,
  }) => {
    await paste(page, GRAPH);
    await expect(page.locator(".node")).toHaveCount(5);
    await page
      .getByRole("button", { name: en.input.directed, exact: true })
      .click();
    await pickAlgorithm(page, name);
    await run(page).click();

    const seen = await walk(page, steps.length, structure);
    expect(seen.map(({ trace }) => trace)).toEqual(steps);

    // The table of the panel says the same as the canvas.
    for (const [k, { trace, table }] of seen.entries()) {
      const nodes = (trace.split(" | ")[2] ?? "").split(" ");
      expect(table, `the table at step ${String(k + 1)}`).toEqual(
        nodes.map((node) => ({
          value: node === "–" ? noValue : node.replace(/[*✓]/g, ""),
          state: node.includes("*")
            ? `● ${en.player.current}`
            : node.includes("✓")
              ? `✓ ${en.player.finished}`
              : node === "–"
                ? "–"
                : en.player.reached,
        })),
      );
    }
    await expectSameAgain(page, seen, structure);
  });

  test(`${name} shows the same at any step of a longer run`, async ({
    page,
  }) => {
    test.slow();
    // Three edges into most nodes, with weights that keep improving distances.
    const edges = Array.from({ length: 60 }, (_, i) => {
      const u = i % 20;
      const v = (u + 1 + 3 * Math.floor(i / 20)) % 20;
      return [u + 1, v + 1, ((i * 37) % 23) + 1].join(" ");
    });
    await paste(page, ["20 60", ...edges].join("\n"));
    await expect(page.locator(".node")).toHaveCount(20);
    await pickAlgorithm(page, name);
    await run(page).click();
    const position = page.locator(".player-position");
    await expect(position).toContainText("Step 1 /");
    const total = Number((await position.textContent())?.split("/")[1]);
    expect(total).toBeGreaterThan(100);

    const seen = await walk(page, total, structure);
    await expectSameAgain(page, seen, structure);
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
