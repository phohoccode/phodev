import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Keep the ZMP development configuration untouched; this config builds the
// standard root index.html for CI and local production smoke checks.
export default defineConfig({
  root: ".",
  plugins: [react()],
  resolve: { alias: { "@": "/src" } },
  build: { assetsInlineLimit: 0 },
});
