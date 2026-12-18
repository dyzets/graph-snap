import type { Page } from "@playwright/test";
import type * as Axe from "axe-core";

declare global {
  interface Window {
    axe: typeof Axe;
  }
}

// Playwright reads the file and injects its source inline, so the scan makes no request
// the privacy tests could see. The path is from the repo root, where Playwright runs.
const AXE_PATH = "node_modules/axe-core/axe.min.js";

/** The WCAG 2.2 A and AA rules (spec 8.1). */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export interface Violation {
  readonly rule: string;
  readonly impact: string;
  readonly help: string;
  /** CSS selectors of the elements that break it. */
  readonly targets: readonly string[];
  /** axe's own explanation per element, e.g. the colors and ratio for contrast. */
  readonly details: readonly string[];
}

/** Every WCAG A/AA violation axe finds on the page as it is now. */
export async function axeViolations(page: Page): Promise<Violation[]> {
  if (!(await page.evaluate(() => "axe" in window))) {
    await page.addScriptTag({ path: AXE_PATH });
  }
  return page.evaluate(async (tags) => {
    // A step fades in over 200 ms; measured halfway, its text has half the contrast it
    // settles at. Only finite animations are awaited, so a spinner cannot hang the scan.
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) => animation.effect?.getTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    const { violations } = await window.axe.run(document, {
      runOnly: { type: "tag", values: tags },
    });
    return violations.map((violation) => ({
      rule: violation.id,
      impact: violation.impact ?? "unknown",
      help: violation.help,
      targets: violation.nodes.map(({ target }) => target.join(" ")),
      details: violation.nodes.map(
        ({ failureSummary }) => failureSummary ?? "",
      ),
    }));
  }, TAGS);
}
