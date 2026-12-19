import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// The site hands out copies of the app, the fonts and Workbox, so their license texts go
// with it. Those of the libraries bundled into the JS come from build.license.
const LICENSES = {
  "graphsnap.txt": "LICENSE",
  "inter.txt": "src/ui/fonts/inter-LICENSE.txt",
  "jetbrains-mono.txt": "src/ui/fonts/jetbrains-mono-LICENSE.txt",
  "workbox.txt": "node_modules/workbox-core/LICENSE",
};

const licenseTexts = (): Plugin => ({
  name: "license-texts",
  apply: "build",
  // The workers are built on their own; once is enough.
  applyToEnvironment: ({ name }) => name === "client",
  generateBundle() {
    for (const [name, path] of Object.entries(LICENSES)) {
      this.emitFile({
        type: "asset",
        fileName: `licenses/${name}`,
        source: readFileSync(path, "utf8"),
      });
    }
  },
});

// GitHub Pages serves the repo under /graph-snap/, so every asset needs this prefix.
export default defineConfig({
  base: "/graph-snap/",
  build: { license: { fileName: "licenses/libraries.md" } },
  plugins: [
    react(),
    licenseTexts(),
    // Offline after the first load (spec 8.1, D56). Every built file is precached, the
    // workers and lazy chunks included, since an importer picked while offline must load.
    VitePWA({
      // No prompt: the page never reloads on its own, so nothing is lost mid-edit (D56).
      registerType: "prompt",
      // A tiny deferred script, so the registration code stays out of the main bundle.
      injectRegister: "script-defer",
      // Offline only, not installable (D56).
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{html,js,css,woff2,svg,png,ico,json,txt}"],
        // Not part of the app, so not worth a download by every visitor.
        globIgnores: ["licenses/**", "link-preview.png"],
        cleanupOutdatedCaches: true,
        // A new version takes over as soon as it is installed, so the next load or refresh
        // shows it, without closing every tab first (D56).
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
});
