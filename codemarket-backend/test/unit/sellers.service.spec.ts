import { SellersService } from "../../src/sellers/sellers.service";

describe("SellersService public profile stats", () => {
  it("returns null instead of 0 for a seller without reviews", async () => {
    const prisma = {
      sellerProfile: {
        findFirst: jest.fn().mockResolvedValue({
          id: "seller-pho",
          shopName: "PHOHOCCODE",
          slug: "pho",
          bio: null,
          avatarUrl: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        }),
      },
      product: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 4 },
          _sum: { salesCount: 5 },
        }),
      },
      shopFollow: {
        count: jest.fn().mockResolvedValue(7),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    } as any;

    const result = await new SellersService(prisma).findPublicProfile("pho");

    expect(result).toMatchObject({
      totalProducts: 4,
      totalSales: 5,
      averageRating: null,
      reviewCount: 0,
      followerCount: 7,
    });
    expect(prisma.product.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sellerId: "seller-pho",
          status: "approved",
          deletedAt: null,
        },
      }),
    );
  });

  it("uses the direct review average and count for public reputation", async () => {
    const prisma = {
      sellerProfile: {
        findFirst: jest.fn().mockResolvedValue({
          id: "seller-pho",
          shopName: "PHOHOCCODE",
          slug: "pho",
          bio: null,
          avatarUrl: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        }),
      },
      product: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 2 },
          _sum: { salesCount: 5 },
        }),
      },
      shopFollow: {
        count: jest.fn().mockResolvedValue(0),
      },
      $queryRaw: jest
        .fn()
        .mockResolvedValue([
          { sellerId: "seller-pho", ratingSum: 32, reviewCount: 10 },
        ]),
    } as any;

    const result = await new SellersService(prisma).findPublicProfile("pho");

    expect(result.averageRating).toBe(3.2);
    expect(result.reviewCount).toBe(10);
  });
});
