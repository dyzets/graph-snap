// @ts-check
import { defineConfig } from "eslint/config";
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Directories under src/ that architecture rules talk about (CLAUDE.md, spec 5.2).
 * @typedef {"core" | "algorithms" | "importers" | "player" | "share" | "store" | "workers" | "ui" | "i18n"} Zone
 */

/** @type {Zone[]} */
const ZONES = [
  "core",
  "algorithms",
  "importers",
  "player",
  "share",
  "store",
  "workers",
  "ui",
  "i18n",
];

/**
 * What each zone may import from src/ (spec 5.2). Anything not listed is forbidden.
 * `typesOnly` zones may be imported with `import type` only.
 * @type {Partial<Record<Zone, { allow: Zone[]; typesOnly?: Zone[] }>>}
 */
const ALLOWED = {
  core: { allow: [] },
  algorithms: { allow: ["core"] },
  importers: { allow: ["core"] },
  player: { allow: ["core"], typesOnly: ["algorithms"] },
  share: { allow: ["core"] },
  store: { allow: ["core", "share"] },
  workers: { allow: ["core", "algorithms", "importers"] },
};

/** Zones that must run in Node: no React, no DOM, no browser globals. */
const PURE_ZONES = ["core", "algorithms", "importers", "player", "share"];

// Imports are relative ("../ui/App.tsx"), so match the zone as a whole path segment.
// A zone imported from inside itself ("./x.ts") never contains its own name as a segment,
// except through a pointless "../<zone>/" detour, which is harmless.
/** @param {string} zone */
const segment = (zone) => `(^|/)${zone}(/|$)`;

/**
 * @param {Zone} zone
 * @param {Zone} target
 */
const message = (zone, target) =>
  `src/${zone}/ must not import src/${target}/ (see the dependency table in CLAUDE.md). ` +
  `If you need to, the code is in the wrong directory.`;

const REACT_PATTERN = {
  regex: "^react(-dom)?(/|$)",
  message:
    "This directory must run in Node: no React (CLAUDE.md, architecture rule 1).",
};

const BROWSER_GLOBALS = [
  "window",
  "document",
  "navigator",
  "location",
  "history",
  "localStorage",
  "sessionStorage",
  "self",
  "globalThis",
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "Worker",
  "requestAnimationFrame",
  "cancelAnimationFrame",
].map((name) => ({
  name,
  message:
    "This directory must run in Node and never touch browser APIs (CLAUDE.md, architecture rule 1). " +
    "share/ reaches localStorage through an injected interface.",
}));

/** @returns {import("eslint").Linter.Config[]} */
function boundaryConfigs() {
  return Object.entries(ALLOWED).map(([zoneName, rule]) => {
    const zone = /** @type {Zone} */ (zoneName);
    const typesOnly = rule.typesOnly ?? [];
    const forbidden = ZONES.filter(
      (z) => z !== zone && !rule.allow.includes(z) && !typesOnly.includes(z),
    );
    const patterns = [
      ...forbidden.map((target) => ({
        regex: segment(target),
        message: message(zone, target),
      })),
      ...typesOnly.map((target) => ({
        regex: segment(target),
        allowTypeImports: true,
        message: `src/${zone}/ may import only types from src/${target}/ (use \`import type\`).`,
      })),
      ...(PURE_ZONES.includes(zone) ? [REACT_PATTERN] : []),
    ];
    return {
      name: `graph-snap/boundaries/${zone}`,
      files: [`src/${zone}/**/*.{ts,tsx}`],
      rules: {
        "@typescript-eslint/no-restricted-imports": ["error", { patterns }],
        ...(PURE_ZONES.includes(zone)
          ? { "no-restricted-globals": ["error", ...BROWSER_GLOBALS] }
          : {}),
      },
    };
  });
}

export default defineConfig(
  {
    name: "graph-snap/ignores",
    ignores: ["dist/", "coverage/", "test-results/", "playwright-report/"],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    name: "graph-snap/typescript",
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // CLAUDE.md: no `as` casts to work around type errors (`as const` is still allowed).
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    name: "graph-snap/browser",
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
  {
    name: "graph-snap/node",
    files: ["*.{js,ts}", "scripts/**/*.js", "tests/**/*.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    name: "graph-snap/js",
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  ...boundaryConfigs(),
  {
    name: "graph-snap/boundaries/oracles",
    files: ["tests/oracles/**/*.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: segment("algorithms"),
              message:
                "Oracles must be written independently and never import src/algorithms/ (CLAUDE.md, testing rules).",
            },
          ],
        },
      ],
    },
  },
);
