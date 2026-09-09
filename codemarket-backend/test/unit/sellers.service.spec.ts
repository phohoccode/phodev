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

describe("SellersService shop follow email preference", () => {
  it("opts a new follow into the clearly disclosed email channel", async () => {
    const prisma = {
      sellerProfile: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: "seller-1", userId: "owner-1" }),
      },
      shopFollow: {
        create: jest.fn().mockResolvedValue({ id: "follow-1" }),
        findUnique: jest.fn().mockResolvedValue({ emailEnabled: true }),
        count: jest.fn().mockResolvedValue(1),
      },
    };
    const service = new SellersService(prisma as never);

    await expect(service.follow("user-1", "seller-1")).resolves.toMatchObject({
      following: true,
      emailEnabled: true,
    });
    expect(prisma.shopFollow.create).toHaveBeenCalledWith({
      data: {
        followerId: "user-1",
        sellerId: "seller-1",
        emailEnabled: true,
      },
      select: { id: true },
    });
  });

  it("updates only the authenticated user's existing follow", async () => {
    const prisma = {
      sellerProfile: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: "seller-1", userId: "owner-1" }),
      },
      shopFollow: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        count: jest.fn().mockResolvedValue(5),
      },
    };
    const service = new SellersService(prisma as never);

    await expect(
      service.updateFollowEmailPreference("user-1", "seller-1", false),
    ).resolves.toEqual({
      following: true,
      emailEnabled: false,
      followerCount: 5,
    });
    expect(prisma.shopFollow.updateMany).toHaveBeenCalledWith({
      where: { followerId: "user-1", sellerId: "seller-1" },
      data: { emailEnabled: false },
    });
  });

  it("does not create a follow while changing an email preference", async () => {
    const prisma = {
      sellerProfile: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: "seller-1", userId: "owner-1" }),
      },
      shopFollow: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        count: jest.fn(),
        create: jest.fn(),
      },
    };
    const service = new SellersService(prisma as never);

    await expect(
      service.updateFollowEmailPreference("user-1", "seller-1", true),
    ).rejects.toMatchObject({ status: 404 });
    expect(prisma.shopFollow.create).not.toHaveBeenCalled();
  });
});
