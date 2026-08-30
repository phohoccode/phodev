import { SellerRankingService } from "../../src/sellers/seller-ranking.service";

describe("Seller ranking service (aggregate contract)", () => {
  function createService() {
    const prisma = {
      sellerProfile: { findMany: jest.fn() },
      orderItem: { groupBy: jest.fn() },
      product: { groupBy: jest.fn() },
      review: { aggregate: jest.fn() },
      $queryRaw: jest.fn(),
    } as any;
    return { prisma, service: new SellerRankingService(prisma) };
  }

  function setup(prisma: any) {
    prisma.sellerProfile.findMany.mockResolvedValue([
      { id: "seller-a", slug: "seller-a", shopName: "A", avatarUrl: null },
      { id: "seller-b", slug: "seller-b", shopName: "B", avatarUrl: null },
    ]);
    prisma.orderItem.groupBy.mockResolvedValue([
      {
        sellerId: "seller-a",
        _count: { _all: 2 },
        _sum: { totalPrice: 80000 },
      },
      {
        sellerId: "seller-b",
        _count: { _all: 1 },
        _sum: { totalPrice: 10000 },
      },
    ]);
    prisma.product.groupBy.mockResolvedValue([
      { sellerId: "seller-a", _count: { _all: 2 } },
      { sellerId: "seller-b", _count: { _all: 1 } },
    ]);
    prisma.$queryRaw.mockResolvedValue([
      { sellerId: "seller-a", ratingSum: 9, reviewCount: 2 },
      { sellerId: "seller-b", ratingSum: 5, reviewCount: 1 },
    ]);
    prisma.review.aggregate.mockResolvedValue({
      _sum: { rating: 14 },
      _count: { _all: 3 },
    });
  }

  it("attributes seller-specific order-item amounts and never exposes revenue", async () => {
    const { prisma, service } = createService();
    setup(prisma);

    const result = await service.getRanking({ period: "all", limit: 10 });

    expect(result.items).toHaveLength(2);
    expect(result.items[0].stats.salesCount).toBe(2);
    expect(result.items[1].stats.salesCount).toBe(1);
    expect(result.items[0]).not.toHaveProperty("revenue");
    expect(result.items[0]).not.toHaveProperty("walletBalance");
    expect(prisma.orderItem.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          order: expect.objectContaining({ status: "paid" }),
        }),
      }),
    );
  });

  it("uses deterministic tie-breaks for identical metrics", async () => {
    const { prisma, service } = createService();
    prisma.sellerProfile.findMany.mockResolvedValue([
      { id: "seller-z", slug: "z", shopName: "Z", avatarUrl: null },
      { id: "seller-a", slug: "a", shopName: "A", avatarUrl: null },
    ]);
    prisma.orderItem.groupBy.mockResolvedValue([]);
    prisma.product.groupBy.mockResolvedValue([
      { sellerId: "seller-z", _count: { _all: 1 } },
      { sellerId: "seller-a", _count: { _all: 1 } },
    ]);
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.review.aggregate.mockResolvedValue({
      _sum: { rating: 0 },
      _count: { _all: 0 },
    });

    const result = await service.getRanking({ period: "week", limit: 50 });

    expect(result.items.map((item) => item.seller.id)).toEqual([
      "seller-a",
      "seller-z",
    ]);
    expect(prisma.orderItem.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          order: expect.objectContaining({
            paidAt: expect.objectContaining({ gte: expect.any(Date) }),
          }),
        }),
      }),
    );
  });
});
