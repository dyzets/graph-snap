import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serves the repo under /graph-snap/, so every asset needs this prefix.
export default defineConfig({
  base: "/graph-snap/",
  plugins: [
    react(),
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
        cleanupOutdatedCaches: true,
        // A new version takes over as soon as it is installed, so the next load or refresh
        // shows it, without closing every tab first (D56).
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
});
