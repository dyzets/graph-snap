import { expect, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };

test("the page loads with its title, bundled fonts and no outside requests", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? "").origin;
  const outside: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol !== "data:" && url.origin !== origin)
      outside.push(request.url());
  });
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("./");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    en.app.title,
  );

  // The body uses Inter, which must come from the bundled file (D30), not a fallback.
  // document.fonts.check() is true even for a family with no face at all, so look for
  // the bundled face itself and its state.
  const interLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some(
      (face) =>
        face.family.replaceAll('"', "") === "Inter" && face.status === "loaded",
    );
  });
  expect(interLoaded).toBe(true);

  await page.waitForLoadState("networkidle");
  expect(outside, "requests that left the app").toEqual([]);
  expect(errors, "console errors").toEqual([]);
});
