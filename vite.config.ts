import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the repo under /graph-snap/, so every asset needs this prefix.
export default defineConfig({
  base: "/graph-snap/",
  plugins: [react()],
});
