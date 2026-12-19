import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { type Drawing, readDrawing } from "./support/drawing.ts";
import { box, paste, readDetected, readText } from "./support/text-box.ts";
import { openApp } from "./support/app.ts";

// Criteria 1 and 2 of spec section 10, checked on the whole page.

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
});

const { headers, base0, base1, weighted, unweighted, undirected } = en.detected;

for (const { name, header = [], edges, nodes, detected } of [
  {
    name: "n m header, 1-indexed, weighted",
    header: ["4 3"],
    edges: ["1 2 5", "2 3 -1", "4 1 2.5"],
    nodes: ["1", "2", "3", "4"],
    detected: [headers["n-m"], base1, weighted],
  },
  {
    name: "n m header, 1-indexed, unweighted, with an isolated node",
    header: ["4 3"],
    edges: ["1 2", "3 1", "3 2"],
    nodes: ["1", "2", "3", "4"],
    detected: [headers["n-m"], base1, unweighted],
  },
  {
    name: "n m header, 0-indexed, weighted, with parallel edges",
    header: ["3 4"],
    edges: ["0 1 5", "0 1 6", "1 0 7", "2 1 8"],
    nodes: ["0", "1", "2"],
    detected: [headers["n-m"], base0, weighted],
  },
  {
    name: "n m header, 0-indexed, unweighted, with a self-loop",
    header: ["3 3"],
    edges: ["0 1", "2 2", "1 2"],
    nodes: ["0", "1", "2"],
    detected: [headers["n-m"], base0, unweighted],
  },
  {
    name: "n header of a tree",
    header: ["5"],
    edges: ["1 2", "1 3", "3 4", "3 5"],
    nodes: ["1", "2", "3", "4", "5"],
    detected: [headers.n, base1, unweighted],
  },
  {
    name: "no header, 1-indexed, weighted",
    edges: ["1 2 5", "2 3 6", "3 1 7"],
    nodes: ["1", "2", "3"],
    detected: [headers.none, base1, weighted],
  },
  {
    name: "no header, 1-indexed, unweighted",
    edges: ["1 2", "2 3", "3 1"],
    nodes: ["1", "2", "3"],
    detected: [headers.none, base1, unweighted],
  },
  {
    name: "no header, 0-indexed, weighted",
    edges: ["0 1 5", "1 2 6", "2 0 7"],
    nodes: ["0", "1", "2"],
    detected: [headers.none, base0, weighted],
  },
  {
    name: "no header, 0-indexed, unweighted",
    edges: ["0 1", "1 2", "2 0"],
    nodes: ["0", "1", "2"],
    detected: [headers.none, base0, unweighted],
  },
]) {
  test(`draws pasted input: ${name}`, async ({ page }) => {
    await paste(page, [...header, ...edges].join("\n"));
    await expect
      .poll(() => readDrawing(page))
      .toEqual({ nodes, edges, arrows: 0, pinned: [] });
    const [style, ...items] = detected;
    expect(await readDetected(page)).toBe(
      [`${style ?? ""} (auto)`, en.detected.numbers, ...items, undirected].join(
        " · ",
      ),
    );
    await expect(page.locator(".cm-lintRange")).toHaveCount(0);
  });
}

interface Shown {
  readonly text: string;
  readonly detected: string;
  readonly drawing: Drawing;
}

const shown = async (page: Page): Promise<Shown> => ({
  text: await readText(page),
  detected: await readDetected(page),
  drawing: await readDrawing(page),
});

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const flag = (page: Page, name: string) =>
  page.getByRole("switch", { name, exact: true });
/** The names of these two buttons contain the modifier key, which differs per system. */
const undoButton = (page: Page) => page.getByRole("button", { name: /^Undo/ });
const redoButton = (page: Page) => page.getByRole("button", { name: /^Redo/ });

async function middle(page: Page, selector: string) {
  const area = await page.locator(selector).boundingBox();
  if (area === null) throw new Error(`${selector} is not visible`);
  return { x: area.x + area.width / 2, y: area.y + area.height / 2 };
}
const nodeAt = (page: Page, id: number) =>
  middle(page, `[data-node="${String(id)}"] .node-circle`);
const weightAt = (page: Page, id: number) =>
  middle(page, `.edge-weight[data-edge="${String(id)}"]`);

async function drag(
  page: Page,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
}

/** Force layout has stopped, so nodes are not moving away from the pointer. */
const settled = (page: Page) =>
  expect(page.getByRole("contentinfo")).toContainText(en.autosave.status.saved);

/** Every kind of edit in M1, with its name in the undo tooltip. */
const ACTIONS: readonly {
  readonly name: string;
  readonly label: string;
  /** The edit changes the structure on the canvas, so the text is written again. */
  readonly writesText?: true;
  /** Only positions change, which are compared in canvas-view.spec.ts. */
  readonly movesOnly?: true;
  readonly run: (page: Page) => Promise<void>;
}[] = [
  {
    name: "paste a text with a comment and a bad line",
    label: en.command.editText,
    run: (page) => paste(page, "# mine\n4 4\n1 2 5\n2 3 6\noops\n3 4 7"),
  },
  {
    name: "type a line",
    label: en.command.editText,
    run: async (page) => {
      // A pause this long starts a new undo step (D18).
      await page.waitForTimeout(1100);
      await page.keyboard.type("\n4 1  8");
      // The text is read a moment after typing stops.
      await expect(page.locator(".edge")).toHaveCount(4);
    },
  },
  {
    name: "add a node",
    label: en.command.addNode,
    writesText: true,
    run: async (page) => {
      const canvas = await page.getByRole("img").boundingBox();
      if (canvas === null) throw new Error("no canvas");
      await page.mouse.dblclick(canvas.x + 60, canvas.y + canvas.height - 60);
    },
  },
  {
    name: "add an edge",
    label: en.command.addEdge,
    writesText: true,
    run: async (page) => {
      await page.keyboard.down("Shift");
      await drag(page, await nodeAt(page, 4), await nodeAt(page, 0));
      await page.keyboard.up("Shift");
      await page.keyboard.press("Escape");
    },
  },
  {
    name: "change a weight",
    label: en.command.setWeight,
    writesText: true,
    run: async (page) => {
      const at = await weightAt(page, 0);
      await page.mouse.dblclick(at.x, at.y);
      await page.keyboard.type("-2.5");
      await page.keyboard.press("Enter");
    },
  },
  {
    name: "move a node",
    label: en.command.moveNodes,
    movesOnly: true,
    run: async (page) => {
      const from = await nodeAt(page, 1);
      await drag(page, from, { x: from.x + 40, y: from.y + 30 });
    },
  },
  {
    name: "delete an edge",
    label: en.command.removeEdge,
    writesText: true,
    run: async (page) => {
      const at = await weightAt(page, 3);
      await page.mouse.click(at.x, at.y);
      await page.keyboard.press("Delete");
    },
  },
  {
    name: "delete a node",
    label: en.command.removeNode,
    writesText: true,
    run: async (page) => {
      const at = await nodeAt(page, 2);
      // With Shift a click only selects; without, it would be a step of its own.
      await page.keyboard.down("Shift");
      await page.mouse.click(at.x, at.y);
      await page.keyboard.up("Shift");
      await page.keyboard.press("Delete");
    },
  },
  {
    name: "pin a node",
    label: en.command.pinNodes,
    run: async (page) => {
      const at = await nodeAt(page, 0);
      await page.mouse.click(at.x, at.y);
    },
  },
  {
    name: "unpin it",
    label: en.command.unpinNodes,
    run: async (page) => {
      const at = await nodeAt(page, 0);
      await page.mouse.click(at.x, at.y);
    },
  },
  {
    name: "pin all",
    label: en.command.pinNodes,
    run: (page) => button(page, en.canvas.pinAll).click(),
  },
  {
    name: "unpin all",
    label: en.command.unpinNodes,
    run: (page) => button(page, en.canvas.unpinAll).click(),
  },
  {
    name: "make it directed",
    label: en.command.setFlags,
    writesText: true,
    run: (page) => flag(page, en.input.directed).click(),
  },
  {
    name: "number from 0",
    label: en.command.setFlags,
    writesText: true,
    run: (page) => button(page, en.input.base0).click(),
  },
  {
    name: "hide the weights",
    label: en.command.setFlags,
    writesText: true,
    run: (page) => flag(page, en.input.weighted).click(),
  },
  {
    name: "read the text with another header",
    label: en.command.editText,
    run: async (page) => {
      await page
        .getByLabel(en.detected.header)
        .selectOption(en.detected.headers.none);
    },
  },
];

test("every action can be undone and redone, with text and canvas in step", async ({
  page,
}) => {
  test.slow();
  const states = [await shown(page)];

  for (const { name, label, writesText, movesOnly, run } of ACTIONS) {
    await test.step(name, async () => {
      await settled(page);
      const before = await shown(page);
      await run(page);
      await expect(undoButton(page)).toHaveAttribute(
        "title",
        new RegExp(`: ${label}$`),
      );
      if (movesOnly !== true) {
        await expect.poll(() => shown(page)).not.toEqual(before);
      }
      await settled(page);
      const after = await shown(page);
      if (writesText) {
        const { nodes, edges } = after.drawing;
        const lines = after.text.split("\n");
        expect(lines[0]).toBe(
          `${String(nodes.length)} ${String(edges.length)}`,
        );
        expect(lines.slice(1)).toEqual(edges);
      }
      states.push(after);
    });
  }

  for (let i = ACTIONS.length - 1; i >= 0; i--) {
    await undoButton(page).click();
    await expect
      .poll(() => shown(page), `undo: ${ACTIONS[i]?.name ?? ""}`)
      .toEqual(states[i]);
  }
  await expect(undoButton(page)).toBeDisabled();

  for (const [i, { name }] of ACTIONS.entries()) {
    await redoButton(page).click();
    await expect
      .poll(() => shown(page), `redo: ${name}`)
      .toEqual(states[i + 1]);
  }
  await expect(redoButton(page)).toBeDisabled();
});
