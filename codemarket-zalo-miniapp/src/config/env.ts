const readValue = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const configuredApiUrl = readValue(import.meta.env.VITE_API_BASE_URL);

export const env = {
  appName: readValue(import.meta.env.VITE_APP_NAME) ?? "PHODEV.STORE",
  apiBaseUrl: configuredApiUrl,
  mode: import.meta.env.MODE,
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

  return env.apiBaseUrl.replace(/\/+$/, "");
}
