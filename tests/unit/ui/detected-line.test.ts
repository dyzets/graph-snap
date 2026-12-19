import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import en from "../../../src/i18n/en.json" with { type: "json" };
import { createEditorStore } from "../../../src/store/editor-store.ts";
import { createViewStore } from "../../../src/ui/canvas/view-store.ts";
import { DetectedLine } from "../../../src/ui/input/DetectedLine.tsx";
import { createTextSync } from "../../../src/ui/input/text-sync.ts";
import { cpFixtures } from "../../support/cp-fixtures.ts";

/** The header choice and the other items as shown after pasting a text. */
function shownFor(text: string): (string | undefined)[] {
  const store = createEditorStore();
  store.getState().setText(text, { replaced: true });
  const html = renderToStaticMarkup(
    createElement(DetectedLine, {
      session: {
        // Rendering to a string reads the initial state, so give it the current one.
        store: { ...store, getInitialState: store.getState },
        view: createViewStore(store),
        textSync: createTextSync(store),
      },
    }),
  );
  const header = /<option[^>]*selected[^>]*>([^<]*)</.exec(html)?.[1];
  const items = [...html.matchAll(/<button[^>]*>([^<]*)</g)].map((m) => m[1]);
  return [header, ...items];
}

// Spec section 10: the "Detected" line is correct for every fixture.
it.each(cpFixtures)("is correct for $name", ({ text, expected }) => {
  const headers = new Map(Object.entries(en.detected.headers));
  expect(shownFor(text)).toEqual([
    `${headers.get(expected.header) ?? "?"} (auto)`,
    en.detected.numbers,
    expected.indexBase === 0 ? en.detected.base0 : en.detected.base1,
    expected.weighted ? en.detected.weighted : en.detected.unweighted,
    en.detected.undirected,
  ]);
});

it("says names instead of a numbering for a text of names (D64)", () => {
  expect(shownFor("Hanoi Hue 5\nHue Vinh 3")).toEqual([
    `${en.detected.headers.none} (auto)`,
    en.detected.names,
    en.detected.weighted,
    en.detected.undirected,
  ]);
});
