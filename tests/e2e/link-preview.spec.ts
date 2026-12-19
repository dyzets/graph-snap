import { expect, test } from "@playwright/test";

const SITE = "https://dyzets.github.io/graph-snap/";

test("a link to the site has a description and a picture that exists", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /step by step/,
  );
  const image = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(image).toContain(SITE);
  const response = await page.request.get(
    `./${(image ?? "").slice(SITE.length)}`,
  );
  // The preview server answers unknown paths with the page itself.
  expect(response.headers()["content-type"]).toBe("image/png");
});
