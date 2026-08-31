const readValue = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const configuredApiUrl = readValue(import.meta.env.VITE_API_BASE_URL);
const configuredMiniAppEnv = readValue(import.meta.env.VITE_MINI_APP_ENV)?.toLowerCase();
const miniAppEnv = configuredMiniAppEnv ?? (import.meta.env.PROD ? "production" : "development");

if (miniAppEnv !== "development" && miniAppEnv !== "production") {
  throw new Error("VITE_MINI_APP_ENV must be either development or production.");
}

export const env = {
  appName: readValue(import.meta.env.VITE_APP_NAME) ?? "PHODEV.STORE",
  apiBaseUrl: configuredApiUrl,
  mode: import.meta.env.MODE,
  miniAppEnv,
} as const;

export function getApiBaseUrl(): string {
  if (!env.apiBaseUrl) {
    throw new Error(
      "VITE_API_BASE_URL is not configured. Copy .env.example to .env and set the API URL.",
    );
  }

  if (!/^https?:\/\//i.test(env.apiBaseUrl)) {
    throw new Error("VITE_API_BASE_URL must use an http:// or https:// URL.");
  }

  if (env.miniAppEnv === "production") {
    let parsed: URL;
    try { parsed = new URL(env.apiBaseUrl); } catch { throw new Error("Production API URL is invalid."); }
    if (parsed.protocol !== "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "0.0.0.0") {
      throw new Error("Production Mini App requires an HTTPS non-localhost API URL.");
    }
  }

  return env.apiBaseUrl.replace(/\/+$/, "");
}
