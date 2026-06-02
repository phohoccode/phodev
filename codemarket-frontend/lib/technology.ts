export interface TechnologyOption {
  label: string;
  value: string;
}

export function normalizeTechnology(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/\./g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildTechnologyOptions(values: string[]) {
  const options = new Map<string, TechnologyOption>();

  values.forEach((value) => {
    const label = value.trim();
    const normalized = normalizeTechnology(label);
    if (!label || !normalized || options.has(normalized)) return;
    options.set(normalized, { label, value: normalized });
  });

  return Array.from(options.values()).sort((a, b) =>
    a.label.localeCompare(b.label),
  );
}
