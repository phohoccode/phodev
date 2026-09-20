import "server-only";

export function getInternalApiBaseUrl() {
  const value = process.env.INTERNAL_API_URL?.trim();
  if (!value) {
    throw new Error(
      "INTERNAL_API_URL is required for server-side API requests.",
    );
  }
  return value;
}
