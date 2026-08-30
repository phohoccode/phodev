export function displayRouteParam(value: string | undefined): string {
  if (!value) return "không xác định";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
