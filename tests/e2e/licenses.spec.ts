import { expect, test } from "@playwright/test";

// The MIT license and the SIL Open Font License both ask for their text with every copy.
for (const [file, text] of [
  ["graphsnap.txt", "MIT License"],
  ["inter.txt", "SIL OPEN FONT LICENSE"],
  ["jetbrains-mono.txt", "SIL OPEN FONT LICENSE"],
  ["workbox.txt", "Permission is hereby granted"],
  ["libraries.md", "react-dom"],
] as const) {
  test(`the site carries licenses/${file}`, async ({ request }) => {
    const response = await request.get(`./licenses/${file}`);
    expect(await response.text()).toContain(text);
  });
}
