import { SellerRankingService } from "../../src/sellers/seller-ranking.service";

describe("Seller ranking service (aggregate contract)", () => {
  function createService() {
    const prisma = {
      sellerProfile: { findMany: jest.fn() },
      product: { groupBy: jest.fn() },
      $queryRaw: jest.fn(),
    } as any;
    return { prisma, service: new SellerRankingService(prisma) };
  }

  function setup(prisma: any) {
    prisma.sellerProfile.findMany.mockResolvedValue([
      { id: "seller-a", slug: "seller-a", shopName: "A", avatarUrl: null },
      { id: "seller-b", slug: "seller-b", shopName: "B", avatarUrl: null },
    ]);
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          sellerId: "seller-a",
          salesCount: 2,
          revenue: 80000,
        },
        {
          sellerId: "seller-b",
          salesCount: 1,
          revenue: 10000,
        },
      ])
      .mockResolvedValueOnce([
        { sellerId: "seller-a", ratingSum: 9, reviewCount: 2 },
        { sellerId: "seller-b", ratingSum: 5, reviewCount: 1 },
      ])
      .mockResolvedValueOnce([{ ratingSum: 14, reviewCount: 3 }]);
    prisma.product.groupBy.mockResolvedValue([
      { sellerId: "seller-a", _count: { _all: 2 } },
      { sellerId: "seller-b", _count: { _all: 1 } },
    ]);
  }

  it("attributes seller-specific order-item amounts and never exposes revenue", async () => {
    const { prisma, service } = createService();
    setup(prisma);

    const result = await service.getRanking({ period: "all", limit: 10 });

    expect(result.items).toHaveLength(2);
    expect(result.items[0].stats.salesCount).toBe(2);
    expect(result.items[1].stats.salesCount).toBe(1);
    expect(result.items[0].stats.averageRating).toBe(4.5);
    expect(result.items[0].stats.reviewCount).toBe(2);
    expect(result.items[0].stats.approvedProductCount).toBe(2);
    expect(
      result.items.every(
        (item) =>
          Number.isFinite(item.score) && item.score >= 0 && item.score <= 100,
      ),
    ).toBe(true);
    expect(result.items[0]).not.toHaveProperty("revenue");
    expect(result.items[0]).not.toHaveProperty("walletBalance");
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
  });

  it("keeps period sales separate from lifetime reputation and current product visibility", async () => {
    const { prisma, service } = createService();
    prisma.sellerProfile.findMany.mockResolvedValue([
      { id: "seller-pho", slug: "pho", shopName: "PHOHOCCODE", avatarUrl: null },
    ]);
    prisma.product.groupBy.mockResolvedValue([
      { sellerId: "seller-pho", _count: { _all: 4 } },
    ]);
    prisma.$queryRaw
      .mockResolvedValueOnce([
        { sellerId: "seller-pho", salesCount: 1, revenue: 100000 },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ratingSum: 0, reviewCount: 0 }]);

    const result = await service.getRanking({ period: "month", limit: 5 });

    expect(result.items[0].stats).toEqual({
      salesCount: 1,
      averageRating: null,
      reviewCount: 0,
      approvedProductCount: 4,
    });
  });

  it("uses a direct lifetime review average for public reputation", async () => {
    const { prisma, service } = createService();
    prisma.sellerProfile.findMany.mockResolvedValue([
      { id: "seller-pho", slug: "pho", shopName: "PHOHOCCODE", avatarUrl: null },
    ]);
    prisma.product.groupBy.mockResolvedValue([
      { sellerId: "seller-pho", _count: { _all: 2 } },
    ]);
    prisma.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { sellerId: "seller-pho", ratingSum: 32, reviewCount: 10 },
      ])
      .mockResolvedValueOnce([{ ratingSum: 32, reviewCount: 10 }]);

    const result = await service.getRanking({ period: "month", limit: 5 });

    expect(result.items[0].stats.averageRating).toBe(3.2);
    expect(result.items[0].stats.reviewCount).toBe(10);
  });

  it("uses deterministic tie-breaks for identical metrics", async () => {
    const { prisma, service } = createService();
    prisma.sellerProfile.findMany.mockResolvedValue([
      { id: "seller-z", slug: "z", shopName: "Z", avatarUrl: null },
      { id: "seller-a", slug: "a", shopName: "A", avatarUrl: null },
    ]);
    prisma.product.groupBy.mockResolvedValue([
      { sellerId: "seller-z", _count: { _all: 1 } },
      { sellerId: "seller-a", _count: { _all: 1 } },
    ]);
    prisma.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ratingSum: 0, reviewCount: 0 }]);

    const result = await service.getRanking({ period: "week", limit: 50 });

    expect(result.items.map((item) => item.seller.id)).toEqual([
      "seller-a",
      "seller-z",
    ]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
  });

  it("reuses a period cache, slices limits, and isolates periods", async () => {
    const { prisma, service } = createService();
    setup(prisma);

    const month = await service.getRanking({ period: "month", limit: 1 });
    const monthExpanded = await service.getRanking({
      period: "month",
      limit: 2,
    });

    expect(month.items).toHaveLength(1);
    expect(monthExpanded.items).toHaveLength(2);
    expect(month.generatedAt).toBe(monthExpanded.generatedAt);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);

    prisma.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ratingSum: 0, reviewCount: 0 }]);
    const week = await service.getRanking({ period: "week", limit: 2 });

    expect(week.period).toBe("week");
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(6);
  });

  it("single-flights concurrent cache misses for the same period", async () => {
    const { prisma, service } = createService();
    setup(prisma);

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        service.getRanking({ period: "all", limit: 2 }),
      ),
    );

    expect(new Set(results.map((result) => result.generatedAt)).size).toBe(1);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
  });

  it("invalidates cached ranking results after a successful mutation", async () => {
    const { prisma, service } = createService();
    setup(prisma);
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-09-07T12:00:00.000Z"));

    try {
      const first = await service.getRanking({ period: "month", limit: 2 });
      prisma.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ ratingSum: 0, reviewCount: 0 }]);
      jest.setSystemTime(new Date("2026-09-07T12:00:01.000Z"));
      service.invalidateCache();
      const second = await service.getRanking({ period: "month", limit: 2 });

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(6);
      expect(second.generatedAt).not.toBe(first.generatedAt);
    } finally {
      jest.useRealTimers();
    }
  });
});
