export const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Convert a UTC instant into the project's Vietnam business-time calendar. */
function vietnamCalendarDate(now: Date) {
  return new Date(now.getTime() + VIETNAM_UTC_OFFSET_MS);
}

export function vietnamMonthStart(now = new Date()) {
  const vietnamNow = vietnamCalendarDate(now);
  const startUtcMs =
    Date.UTC(vietnamNow.getUTCFullYear(), vietnamNow.getUTCMonth(), 1) -
    VIETNAM_UTC_OFFSET_MS;
  return new Date(startUtcMs);
}

export function vietnamDayRange(now = new Date()) {
  const vietnamNow = vietnamCalendarDate(now);
  const startUtcMs =
    Date.UTC(
      vietnamNow.getUTCFullYear(),
      vietnamNow.getUTCMonth(),
      vietnamNow.getUTCDate(),
    ) - VIETNAM_UTC_OFFSET_MS;
  return {
    start: new Date(startUtcMs),
    end: new Date(startUtcMs + 24 * 60 * 60 * 1000 - 1),
  };
}
