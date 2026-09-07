export interface MonthlyRevenueInput {
  month: string;
  revenue: number;
}

export interface RevenueChartPoint {
  key: string;
  year: number;
  month: number;
  revenue: number;
  label: string;
  tooltipLabel: string;
}

function parseMonthKey(value: string) {
  const match = /^(\d{4})-(\d{1,2})$/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  return { year, month };
}

function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function formatRevenueAxisValue(value: number) {
  const absolute = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (absolute >= 1_000_000_000) {
    return `${sign}${formatCompactNumber(absolute / 1_000_000_000)}Tỷ`;
  }
  if (absolute >= 1_000_000) {
    return `${sign}${formatCompactNumber(absolute / 1_000_000)}Tr`;
  }
  if (absolute >= 1_000) {
    return `${sign}${formatCompactNumber(absolute / 1_000)}K`;
  }
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value);
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: value >= 10 ? 0 : 1,
  }).format(value);
}

export function normalizeRevenueSeries(
  values: readonly MonthlyRevenueInput[],
): RevenueChartPoint[] {
  const byKey = new Map<string, number>();
  const parsedValues = values.flatMap((item) => {
    const parsed = parseMonthKey(item.month);
    const revenue = Number(item.revenue);
    if (!parsed || !Number.isFinite(revenue)) return [];

    const key = monthKey(parsed.year, parsed.month);
    byKey.set(key, (byKey.get(key) ?? 0) + revenue);
    return [{ ...parsed, key }];
  });

  if (!parsedValues.length) return [];

  const first = parsedValues.reduce((earliest, current) =>
    current.year < earliest.year ||
    (current.year === earliest.year && current.month < earliest.month)
      ? current
      : earliest,
  );
  const last = parsedValues.reduce((latest, current) =>
    current.year > latest.year ||
    (current.year === latest.year && current.month > latest.month)
      ? current
      : latest,
  );
  const spansYears = first.year !== last.year;
  const result: RevenueChartPoint[] = [];
  let year = first.year;
  let month = first.month;

  while (year < last.year || (year === last.year && month <= last.month)) {
    const key = monthKey(year, month);
    result.push({
      key,
      year,
      month,
      revenue: byKey.get(key) ?? 0,
      label: spansYears ? `T${month}/${String(year).slice(-2)}` : `T${month}`,
      tooltipLabel: `Tháng ${month}/${year}`,
    });

    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  return result;
}
