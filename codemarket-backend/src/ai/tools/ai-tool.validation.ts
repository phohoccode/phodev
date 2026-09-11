export function exactObject(
  input: unknown,
  allowedKeys: readonly string[],
): Record<string, unknown> | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  const value = input as Record<string, unknown>;
  return Object.keys(value).every((key) => allowedKeys.includes(key))
    ? value
    : undefined;
}

export function requiredText(value: unknown, maximum = 200) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized && Array.from(normalized).length <= maximum
    ? normalized
    : undefined;
}

export function optionalText(value: unknown, maximum = 300) {
  if (value === null || value === undefined) return null;
  return requiredText(value, maximum);
}

export function nullableInteger(
  value: unknown,
  minimum: number,
  maximum: number,
) {
  if (value === null || value === undefined) return null;
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= minimum &&
    value <= maximum
    ? (value as number)
    : undefined;
}
