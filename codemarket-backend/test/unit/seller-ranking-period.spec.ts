import { getSellerRankingPeriodFilter } from "../../src/sellers/seller-ranking-period";

describe("seller ranking period windows", () => {
  it("uses the current Vietnam calendar month", () => {
    const now = new Date("2026-09-07T12:00:00.000Z");
    const filter = getSellerRankingPeriodFilter("month", now)!;

    expect(filter.gte.toISOString()).toBe("2026-08-31T17:00:00.000Z");
    expect(filter.lt).toBe(now);
  });

  it("includes the Vietnam month boundary and excludes the prior instant", () => {
    const now = new Date("2026-09-01T00:00:00.000Z");
    const filter = getSellerRankingPeriodFilter("month", now)!;

    expect(filter.gte.toISOString()).toBe("2026-08-31T17:00:00.000Z");
    expect(new Date("2026-08-31T16:59:59.999Z") < filter.gte).toBe(true);
    expect(new Date("2026-08-31T17:00:00.000Z") >= filter.gte).toBe(true);
  });

  it("preserves the rolling seven-day week and all-time behavior", () => {
    const now = new Date("2026-09-07T12:00:00.000Z");
    const week = getSellerRankingPeriodFilter("week", now)!;

    expect(week.gte.toISOString()).toBe("2026-08-31T12:00:00.000Z");
    expect(week.lt).toBe(now);
    expect(getSellerRankingPeriodFilter("all", now)).toBeUndefined();
  });
});
