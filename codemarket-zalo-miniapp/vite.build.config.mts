import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Keep the ZMP development configuration untouched; this config builds the
// standard root index.html for CI and local production smoke checks.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const configuredMiniAppEnv = env.VITE_MINI_APP_ENV?.trim().toLowerCase();
  const miniAppEnv = configuredMiniAppEnv ?? (mode === "production" ? "production" : "development");
  if (miniAppEnv !== "development" && miniAppEnv !== "production") {
    throw new Error("VITE_MINI_APP_ENV must be either development or production.");
  }
  if (mode === "production" && miniAppEnv !== "production") {
    throw new Error("Production builds require VITE_MINI_APP_ENV=production.");
  }
  if (miniAppEnv === "production") {
    const value = env.VITE_API_BASE_URL ?? "";
    let parsed: URL;
    try { parsed = new URL(value); } catch { throw new Error("VITE_API_BASE_URL must be a valid URL for production builds."); }
    if (parsed.protocol !== "https:" || ["localhost", "127.0.0.1", "0.0.0.0"].includes(parsed.hostname)) {
      throw new Error("Production Mini App builds require an HTTPS non-localhost VITE_API_BASE_URL.");
    }
  }
  return {
  root: ".",
  plugins: [react()],
  resolve: { alias: { "@": "/src" } },
  build: { assetsInlineLimit: 0 },
  };
});
