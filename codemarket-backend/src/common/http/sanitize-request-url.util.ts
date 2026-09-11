const SENSITIVE_QUERY_PARAMETERS = new Set([
  "access_token",
  "hub.verify_token",
  "token",
  "link_token",
]);

export function sanitizeRequestUrl(value: string) {
  try {
    const parsed = new URL(value, "http://localhost");
    for (const key of parsed.searchParams.keys()) {
      if (SENSITIVE_QUERY_PARAMETERS.has(key.toLowerCase())) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return value.replace(
      /([?&](?:access_token|hub\.verify_token|token|link_token)=)[^&#]*/gi,
      "$1[REDACTED]",
    );
  }
}
