import { EventEmitter } from "node:events";
import { ConfigService } from "@nestjs/config";
import { PayoutRequestStatus, RoleName } from "@prisma/client";
import { AdminService } from "../../src/admin/admin.service";
import { ShortTtlSingleFlightCache } from "../../src/common/cache/short-ttl-single-flight.cache";
import { DatabaseObservabilityService } from "../../src/common/database/database-observability.service";
import { RequestLoggingMiddleware } from "../../src/common/middleware/request-logging.middleware";
import {
  SellerService,
  sellerRevenueWindowStart,
} from "../../src/seller/seller.service";

function config(values: Record<string, string>): ConfigService {
  return {
    get: (key: string) => values[key],
  } as ConfigService;
}

function adminPrisma() {
  return {
    sellerProfile: { count: jest.fn().mockResolvedValue(1) },
    refund: { count: jest.fn().mockResolvedValue(2) },
    sellerTransaction: {
      count: jest.fn(({ where }) =>
        Promise.resolve(where.status === "pending" ? 3 : 4),
      ),
    },
    dispute: { count: jest.fn().mockResolvedValue(5) },
    payoutRequest: {
      groupBy: jest.fn().mockResolvedValue([
        { status: PayoutRequestStatus.pending, _count: { _all: 6 } },
        { status: PayoutRequestStatus.approved, _count: { _all: 7 } },
      ]),
    },
    productReport: { count: jest.fn().mockResolvedValue(8) },
    conversationReport: { count: jest.fn().mockResolvedValue(9) },
    product: { count: jest.fn().mockResolvedValue(10) },
    messengerConversation: { count: jest.fn().mockResolvedValue(11) },
    payoutIssue: { count: jest.fn().mockResolvedValue(12) },
  };
}

function adminDbCallCount(prisma: ReturnType<typeof adminPrisma>) {
  return [
    prisma.sellerProfile.count,
    prisma.refund.count,
    prisma.sellerTransaction.count,
    prisma.dispute.count,
    prisma.payoutRequest.groupBy,
    prisma.productReport.count,
    prisma.conversationReport.count,
    prisma.product.count,
    prisma.messengerConversation.count,
    prisma.payoutIssue.count,
  ].reduce((total, mock) => total + mock.mock.calls.length, 0);
}

function adminService(prisma: ReturnType<typeof adminPrisma>, ttlMs = 10_000) {
  return new AdminService(
    prisma as never,
    {} as never,
    {} as never,
    undefined,
    undefined,
    undefined,
    undefined,
    config({ ADMIN_ACTION_COUNTS_CACHE_TTL_MS: String(ttlMs) }),
  );
}

describe("Admin action-count query budget", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-09-14T00:00:00.000Z"));
  });

  afterEach(() => jest.useRealTimers());

  it("preserves the response, uses 11 cold calls and zero warm calls", async () => {
    const prisma = adminPrisma();
    const service = adminService(prisma);

    const cold = await service.actionCounts();
    const warm = await service.actionCounts();

    expect(cold).toEqual({
      sellersPending: 1,
      refundsActionable: 2,
      sellerTransactionsActionable: 7,
      disputes: 5,
      payouts: {
        reconciliation: 12,
        pendingReview: 6,
        approvedAwaitingPayment: 7,
        totalActionable: 25,
      },
      productReports: 8,
      chatReports: 9,
      pendingProducts: 10,
      messengerConversationsActionable: 11,
      total: 78,
    });
    expect(warm).toEqual(cold);
    expect(adminDbCallCount(prisma)).toBe(11);
    expect(prisma.payoutRequest.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ["status"],
        _count: { _all: true },
      }),
    );
  });

  it("runs one cold computation for ten concurrent requests after expiry", async () => {
    const prisma = adminPrisma();
    const service = adminService(prisma);
    await service.actionCounts();
    jest.advanceTimersByTime(10_001);

    await Promise.all(Array.from({ length: 10 }, () => service.actionCounts()));

    expect(adminDbCallCount(prisma)).toBe(22);
  });

  it("does not cache a rejected computation", async () => {
    const prisma = adminPrisma();
    const service = adminService(prisma);
    prisma.payoutIssue.count.mockRejectedValueOnce(new Error("database down"));

    await expect(service.actionCounts()).rejects.toThrow("database down");
    await expect(service.actionCounts()).resolves.toMatchObject({ total: 78 });

    expect(prisma.payoutIssue.count).toHaveBeenCalledTimes(2);
  });

  it("disables value caching at TTL zero but retains single-flight", async () => {
    const prisma = adminPrisma();
    const service = adminService(prisma, 0);

    await service.actionCounts();
    await service.actionCounts();

    expect(adminDbCallCount(prisma)).toBe(22);
  });
});

describe("Short TTL single-flight cache", () => {
  it("uses an injected clock and supports explicit invalidation", async () => {
    let now = 100;
    const cache = new ShortTtlSingleFlightCache(10, () => now);
    const loader = jest
      .fn()
      .mockResolvedValueOnce("first")
      .mockResolvedValueOnce("second");

    await expect(cache.getOrLoad(loader)).resolves.toBe("first");
    now = 109;
    await expect(cache.getOrLoad(loader)).resolves.toBe("first");
    cache.invalidate();
    await expect(cache.getOrLoad(loader)).resolves.toBe("second");

    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe("Seller revenue correctness and query shape", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-09-14T12:00:00.000Z"));
  });

  afterEach(() => jest.useRealTimers());

  it("preserves gross paid-order semantics with seven explicit DB calls", async () => {
    const raw = jest.fn((strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      return Promise.resolve(
        sql.includes("orderItemCount")
          ? [
              {
                totalRevenue: "750000",
                totalSales: 5n,
                orderItemCount: 3n,
                followerCount: 4n,
              },
            ]
          : [
              { month: "2026-08", revenue: "250000" },
              { month: "2026-09", revenue: "500000" },
            ],
      );
    });
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: "seller-1",
        }),
      },
      orderItem: {
        groupBy: jest.fn().mockResolvedValue([
          {
            productId: "product-1",
            _sum: { totalPrice: 500_000, quantity: 3 },
          },
          {
            productId: "product-2",
            _sum: { totalPrice: 250_000, quantity: 2 },
          },
        ]),
        findMany: jest.fn().mockResolvedValue([
          {
            productId: "product-1",
            productTitle: "Snapshot One",
            productSlug: "snapshot-one",
          },
          {
            productId: "product-2",
            productTitle: "Snapshot Two",
            productSlug: "snapshot-two",
          },
        ]),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "product-1",
            title: "Live One",
            slug: "live-one",
            status: "approved",
            deletedAt: null,
          },
          {
            id: "product-2",
            title: "Live Two",
            slug: "live-two",
            status: "hidden",
            deletedAt: new Date(),
          },
        ]),
      },
      productImage: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ productId: "product-1", url: "one.webp" }]),
      },
      $queryRaw: raw,
    };
    const observe = jest.fn(
      (_operation: string, callback: () => Promise<unknown>) => callback(),
    );
    const service = new SellerService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      undefined,
      {
        setRequestOperation: jest.fn(),
        measureOperation: observe,
      } as never,
    );

    const result = await service.getRevenue("seller-user-1", RoleName.seller);

    expect(result).toEqual({
      totalRevenue: 750_000,
      totalSales: 5,
      orderItemCount: 3,
      followerCount: 4,
      monthlyRevenue: [
        { month: "2026-08", revenue: 250_000 },
        { month: "2026-09", revenue: 500_000 },
      ],
      topProducts: [
        {
          productId: "product-1",
          title: "Snapshot One",
          slug: "snapshot-one",
          sales: 3,
          revenue: 500_000,
          thumbnail: "one.webp",
          status: "approved",
          isAvailable: true,
        },
        {
          productId: "product-2",
          title: "Snapshot Two",
          slug: "snapshot-two",
          sales: 2,
          revenue: 250_000,
          thumbnail: null,
          status: "hidden",
          isAvailable: false,
        },
      ],
    });
    expect(observe).toHaveBeenCalledTimes(7);
    expect(prisma.orderItem.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sellerId: "seller-1",
          order: { status: "paid", deletedAt: null },
        },
        take: 5,
        orderBy: [
          { _sum: { totalPrice: "desc" } },
          { _sum: { quantity: "desc" } },
          { productId: "asc" },
        ],
      }),
    );
    expect(raw).toHaveBeenCalledTimes(2);
    const summarySql = (raw.mock.calls[0][0] as TemplateStringsArray).join(" ");
    const chartSql = (raw.mock.calls[1][0] as TemplateStringsArray).join(" ");
    expect(summarySql).toContain("COUNT(*) AS orderItemCount");
    expect(summarySql).toContain("FROM shop_follows");
    expect(summarySql).toContain("o.status = 'paid'");
    expect(summarySql).not.toContain("refunds");
    expect(summarySql).not.toContain("disputes");
    expect(summarySql).not.toContain("seller_transactions");
    expect(chartSql).toContain("o.paid_at >=");
    expect(chartSql).toContain("o.paid_at IS NULL AND o.created_at >=");
    expect(chartSql).not.toContain("COALESCE(o.paid_at, o.created_at) >=");
  });

  it("propagates a revenue database failure instead of fabricating zero totals", async () => {
    const databaseError = new Error("database unavailable");
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: "seller-1" }),
      },
      orderItem: { groupBy: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn().mockRejectedValue(databaseError),
    };
    const service = new SellerService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(
      service.getRevenue("seller-user-1", RoleName.seller),
    ).rejects.toBe(databaseError);
  });

  it.each([
    ["month boundary", "2026-09-01T00:00:00.000Z", "2025-10-01T00:00:00.000Z"],
    ["month end", "2026-08-31T23:59:59.999Z", "2025-09-01T00:00:00.000Z"],
    ["year rollover", "2026-01-31T23:59:59.999Z", "2025-02-01T00:00:00.000Z"],
    ["leap date", "2024-02-29T12:00:00.000Z", "2023-03-01T00:00:00.000Z"],
    [
      "timezone boundary",
      "2026-09-01T00:30:00.000+07:00",
      "2025-09-01T00:00:00.000Z",
    ],
  ])("keeps the UTC 12-month window at the %s", (_label, now, expected) => {
    expect(sellerRevenueWindowStart(new Date(now)).toISOString()).toBe(
      expected,
    );
  });
});

describe("Database observability", () => {
  it("correlates safe request, query, cache and transaction summaries", async () => {
    const service = new DatabaseObservabilityService(
      config({
        DB_OBSERVABILITY_ENABLED: "true",
        DB_SLOW_REQUEST_MS: "1",
        DB_SLOW_QUERY_MS: "1",
      }),
    );
    const context = service.createRequestContext("request-1");

    await service.runWithRequest(context, async () => {
      service.setRequestOperation("admin_action_counts");
      service.recordCacheAccess("admin_action_counts", "miss");
      await service.measureOperation(
        "admin_action_counts.products",
        async () => 1,
      );
      await service.measureTransaction(
        "checkout",
        async () => undefined,
        15_000,
        2_000,
      );
    });
    const summary = service.summarizeRequest(context, {
      route: "/api/admin/action-counts",
      method: "GET",
      status: 200,
      durationMs: 12,
    });

    expect(summary).toMatchObject({
      event: "db_request_summary",
      requestId: "request-1",
      operation: "admin_action_counts",
      dbQueryCount: 1,
      transactionCount: 1,
      transactions: [
        {
          operation: "checkout",
          configuredMaxWaitMs: 2_000,
          configuredTimeoutMs: 15_000,
          result: "success",
          errorCategory: null,
        },
      ],
      slowRequest: true,
      cache: {
        admin_action_counts: {
          hit: 0,
          miss: 1,
          expired: 0,
          single_flight_wait: 0,
        },
      },
    });
    expect(JSON.stringify(summary)).not.toContain("SELECT");
    expect(JSON.stringify(summary)).not.toContain("secret");
  });

  it.each([
    ["P2024", "db_pool_timeout"],
    ["P2028", "db_transaction_timeout"],
    ["P2034", "db_deadlock_or_write_conflict"],
  ])("normalizes %s without logging raw errors", async (code, category) => {
    const service = new DatabaseObservabilityService(
      config({ DB_OBSERVABILITY_ENABLED: "true" }),
    );
    const context = service.createRequestContext("request-2");

    await expect(
      service.runWithRequest(context, () =>
        service.measureTransaction("financial_operation", async () => {
          throw { code, message: "secret database details" };
        }),
      ),
    ).rejects.toMatchObject({ code });
    const summary = service.summarizeRequest(context, {
      route: "/api/test",
      method: "POST",
      status: 500,
      durationMs: 10,
    });

    expect(summary?.errors).toEqual({ [category]: 1 });
    expect(JSON.stringify(summary)).not.toContain("secret database details");
  });

  it("normalizes a driver lock-wait timeout without retaining its message", async () => {
    const service = new DatabaseObservabilityService(
      config({ DB_OBSERVABILITY_ENABLED: "true" }),
    );
    const context = service.createRequestContext("request-lock-wait");

    await expect(
      service.runWithRequest(context, () =>
        service.measureTransaction("payout", async () => {
          throw {
            code: "P2010",
            meta: { code: "1205" },
            message: "private lock diagnostics",
          };
        }),
      ),
    ).rejects.toMatchObject({ code: "P2010" });
    const summary = service.summarizeRequest(context, {
      route: "/api/admin/payouts",
      method: "POST",
      status: 500,
      durationMs: 10,
    });

    expect(summary?.errors).toEqual({ db_lock_wait_timeout: 1 });
    expect(summary?.transactions[0]).toMatchObject({
      operation: "payout",
      result: "error",
      errorCategory: "db_lock_wait_timeout",
    });
    expect(JSON.stringify(summary)).not.toContain("private lock diagnostics");
  });

  it.each([
    [
      { code: "P2028", message: "Transaction not found." },
      "db_transaction_not_found",
    ],
    [
      { message: "Server has closed the connection." },
      "db_server_connection_closed",
    ],
    [
      { code: "P2023", message: "Inconsistent column data" },
      "db_data_conversion_inconsistency",
    ],
    [
      { message: "Value was not found in enum RoleName" },
      "db_enum_conversion_error",
    ],
  ])("classifies incident error as %s", (error, expected) => {
    const service = new DatabaseObservabilityService(
      config({ DB_OBSERVABILITY_ENABLED: "true" }),
    );
    expect(service.classifyError(error)).toBe(expected);
  });

  it("emits conversion telemetry without the corrupt value", () => {
    const service = new DatabaseObservabilityService(
      config({ DB_OBSERVABILITY_ENABLED: "true" }),
    );
    const telemetry = service.conversionTelemetry(
      {
        code: "P2023",
        message: "Failed to convert attempts value private@example.com",
      },
      "UserEmailDelivery",
      { attempts: "Int", status: "UserEmailDeliveryStatus" },
    );
    expect(telemetry).toEqual({
      event: "db_data_conversion_error",
      model: "UserEmailDelivery",
      field: "attempts",
      expectedType: "Int",
      errorCategory: "db_data_conversion_inconsistency",
    });
    expect(JSON.stringify(telemetry)).not.toContain("private@example.com");
  });

  it("emits one existing-volume HTTP summary with a safe request ID", async () => {
    const observability = new DatabaseObservabilityService(
      config({ DB_OBSERVABILITY_ENABLED: "true" }),
    );
    const middleware = new RequestLoggingMiddleware(observability);
    const log = jest.fn();
    (middleware as unknown as { logger: { log: typeof log } }).logger = { log };
    const response = Object.assign(new EventEmitter(), {
      statusCode: 200,
      setHeader: jest.fn(),
    });
    const request = {
      header: jest.fn((name: string) =>
        name === "x-request-id" ? "unsafe request\nsecret" : undefined,
      ),
      method: "GET",
      originalUrl: "/api/admin/action-counts?token=secret",
      route: { path: "/admin/action-counts" },
      user: { id: "admin-1", role: "admin" },
    };

    await new Promise<void>((resolve) => {
      middleware.use(request as never, response as never, () => {
        observability.setRequestOperation("admin_action_counts");
        void observability
          .measureOperation("admin_action_counts.products", async () => 1)
          .then(() => {
            response.emit("finish");
            resolve();
          });
      });
    });

    const requestId = response.setHeader.mock.calls[0][1] as string;
    const payload = JSON.parse(log.mock.calls[0][0]);
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(payload).toMatchObject({
      event: "db_request_summary",
      route: "/api/admin/action-counts",
      dbQueryCount: 1,
    });
    expect(payload.url).not.toContain("secret");
    expect(log).toHaveBeenCalledTimes(1);
  });
});
