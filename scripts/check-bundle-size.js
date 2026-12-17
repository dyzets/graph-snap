// @ts-check
// Fails when the JS that index.html loads up front exceeds the budget in spec 8.1.
// Lazy chunks are left out on purpose: heavy libraries must be lazy-loaded, and only
// what blocks the first page load counts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const DIST = "dist";
const BASE = "/graph-snap/";
const BUDGET_KB = 300;

const html = readFileSync(join(DIST, "index.html"), "utf8");
const refs = [
  ...html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g),
].map((match) => match[1] ?? "");

if (refs.length === 0) {
  console.error(
    "No entry script found in dist/index.html; run the build first.",
  );
  process.exit(1);
}

let total = 0;
for (const ref of new Set(refs)) {
  if (!ref.startsWith(BASE)) {
    console.error(`Unexpected script path outside ${BASE}: ${ref}`);
    process.exit(1);
  }
  const size = gzipSync(
    readFileSync(join(DIST, ref.slice(BASE.length))),
  ).length;
  total += size;
  console.log(`${(size / 1024).toFixed(1).padStart(8)} KB gzip  ${ref}`);
}

const totalKb = total / 1024;
console.log(
  `${totalKb.toFixed(1).padStart(8)} KB gzip  total (budget ${String(BUDGET_KB)} KB)`,
);
if (totalKb > BUDGET_KB) {
  console.error(
    `Main JS is over budget by ${(totalKb - BUDGET_KB).toFixed(1)} KB.`,
  );
  process.exit(1);
}
