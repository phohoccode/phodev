import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { RoleName, SellerStatus } from "@prisma/client";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { PrismaService } from "../../src/prisma/prisma.service";
import { ShopFollowEmailController } from "../../src/notifications/shop-follow-email.controller";
import { ShopFollowEmailUnsubscribeService } from "../../src/notifications/shop-follow-email-unsubscribe.service";
import { SellerRankingService } from "../../src/sellers/seller-ranking.service";
import { SellersController } from "../../src/sellers/sellers.controller";
import { SellersService } from "../../src/sellers/sellers.service";

describe("Shop follow foundation (MySQL integration)", () => {
  const jwtSecret = "shop-follow-integration-secret";
  const prisma = new PrismaService();
  let app: INestApplication;
  let baseUrl: string;
  let jwtService: JwtService;
  let unsubscribeService: ShopFollowEmailUnsubscribeService;
  let buyerAId: string;
  let buyerBId: string;
  let targetOwnerId: string;
  let targetSellerId: string;
  let otherSellerOwnerId: string;
  let otherSellerId: string;
  let sequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [SellersController, ShopFollowEmailController],
      providers: [
        SellersService,
        ShopFollowEmailUnsubscribeService,
        JwtStrategy,
        JwtAuthGuard,
        { provide: PrismaService, useValue: prisma },
        {
          provide: SellerRankingService,
          useValue: { getRanking: jest.fn() },
        },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === "JWT_ACCESS_SECRET" ? jwtSecret : undefined,
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.listen(0);
    baseUrl = await app.getUrl();
    jwtService = moduleRef.get(JwtService);
    unsubscribeService = moduleRef.get(ShopFollowEmailUnsubscribeService);
  });

  beforeEach(async () => {
    await removeFixtures();
    sequence = 0;
    await seedActors();
  });

  afterAll(async () => {
    await removeFixtures();
    await app.close();
  });

  async function removeFixtures() {
    await prisma.shopFollow.deleteMany();
    await prisma.sellerProfile.deleteMany({
      where: { slug: { startsWith: "shop-follow-test-" } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: "@shop-follow.test" } },
    });
  }

  async function createUser(roleName: RoleName) {
    sequence += 1;
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName },
    });
    return prisma.user.create({
      data: {
        email: `${roleName}-${sequence}@shop-follow.test`,
        username: `shop-follow-${roleName}-${sequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function seedActors() {
    const buyerA = await createUser(RoleName.user);
    const buyerB = await createUser(RoleName.user);
    const targetOwner = await createUser(RoleName.seller);
    const otherSellerOwner = await createUser(RoleName.seller);
    const targetSeller = await prisma.sellerProfile.create({
      data: {
        userId: targetOwner.id,
        shopName: "Shop Follow Target",
        slug: "shop-follow-test-target",
        status: SellerStatus.approved,
      },
    });
    const otherSeller = await prisma.sellerProfile.create({
      data: {
        userId: otherSellerOwner.id,
        shopName: "Shop Follow Other",
        slug: "shop-follow-test-other",
        status: SellerStatus.approved,
      },
    });

    buyerAId = buyerA.id;
    buyerBId = buyerB.id;
    targetOwnerId = targetOwner.id;
    targetSellerId = targetSeller.id;
    otherSellerOwnerId = otherSellerOwner.id;
    otherSellerId = otherSeller.id;
  }

  function tokenFor(userId: string) {
    return jwtService.sign({ sub: userId });
  }

  function request(path: string, userId?: string, init: RequestInit = {}) {
    return fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: {
        ...(userId ? { Authorization: `Bearer ${tokenFor(userId)}` } : {}),
        ...init.headers,
      },
    });
  }

  it("keeps the storefront public and returns only the follower count", async () => {
    const response = await request("/sellers/shop-follow-test-target");
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body.followerCount).toBe(0);
    expect(body).not.toHaveProperty("followers");
    expect(body).not.toHaveProperty("email");
    expect(body).not.toHaveProperty("userId");
  });

  it("rejects anonymous follow and unfollow requests", async () => {
    const [follow, unfollow] = await Promise.all([
      request(`/sellers/${targetSellerId}/follow`, undefined, {
        method: "POST",
      }),
      request(`/sellers/${targetSellerId}/follow`, undefined, {
        method: "DELETE",
      }),
    ]);

    expect(follow.status).toBe(401);
    expect(unfollow.status).toBe(401);
  });

  it("persists status, deduplicates concurrent follows, and keeps counts authoritative", async () => {
    const initial = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
    );
    expect(await initial.json()).toMatchObject({
      following: false,
      followerCount: 0,
    });

    const first = await request(`/sellers/${targetSellerId}/follow`, buyerAId, {
      method: "POST",
    });
    expect(await first.json()).toMatchObject({
      following: true,
      preferences: {
        notifyNewProducts: true,
        notifyVouchers: true,
        emailEnabled: true,
      },
      followerCount: 1,
    });

    const emailOff = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailEnabled: false }),
      },
    );
    expect(emailOff.status).toBe(200);
    expect(await emailOff.json()).toMatchObject({
      following: true,
      preferences: { emailEnabled: false },
      followerCount: 1,
    });

    const persistedPreference = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
    );
    expect(await persistedPreference.json()).toMatchObject({
      following: true,
      preferences: { emailEnabled: false },
    });

    const duplicate = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      { method: "POST" },
    );
    expect(await duplicate.json()).toMatchObject({
      following: true,
      preferences: { emailEnabled: false },
      followerCount: 1,
    });

    const concurrent = await Promise.all([
      request(`/sellers/${targetSellerId}/follow`, buyerBId, {
        method: "POST",
      }),
      request(`/sellers/${targetSellerId}/follow`, buyerBId, {
        method: "POST",
      }),
    ]);
    expect(concurrent.every((response) => response.status === 201)).toBe(true);
    expect(
      await prisma.shopFollow.count({ where: { sellerId: targetSellerId } }),
    ).toBe(2);

    const sellerFollowingAnother = await request(
      `/sellers/${targetSellerId}/follow`,
      otherSellerOwnerId,
      { method: "POST" },
    );
    expect(sellerFollowingAnother.status).toBe(201);
    expect(await sellerFollowingAnother.json()).toMatchObject({
      following: true,
      followerCount: 3,
    });

    const firstUnfollow = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      { method: "DELETE" },
    );
    expect(await firstUnfollow.json()).toMatchObject({
      following: false,
      followerCount: 2,
    });

    const duplicateUnfollow = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      { method: "DELETE" },
    );
    expect(await duplicateUnfollow.json()).toMatchObject({
      following: false,
      followerCount: 2,
    });
  });

  it("does not create a follow from an email preference update", async () => {
    const response = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailEnabled: true }),
      },
    );

    expect(response.status).toBe(404);
    expect(
      await prisma.shopFollow.findUnique({
        where: {
          followerId_sellerId: {
            followerId: buyerAId,
            sellerId: targetSellerId,
          },
        },
      }),
    ).toBeNull();
  });

  it("lists only the authenticated user's follows with deterministic cursor pagination", async () => {
    await prisma.shopFollow.createMany({
      data: [
        {
          followerId: buyerAId,
          sellerId: targetSellerId,
          notifyNewProducts: false,
          notifyVouchers: true,
          emailEnabled: true,
        },
        {
          followerId: buyerAId,
          sellerId: otherSellerId,
          notifyNewProducts: true,
          notifyVouchers: false,
          emailEnabled: false,
        },
        { followerId: buyerBId, sellerId: targetSellerId },
      ],
    });

    const first = await request("/sellers/following?limit=1", buyerAId);
    const firstBody = (await first.json()) as any;
    expect(first.status).toBe(200);
    expect(firstBody.items).toHaveLength(1);
    expect(firstBody.nextCursor).toEqual(expect.any(String));
    expect(JSON.stringify(firstBody)).not.toContain("@shop-follow.test");
    expect(firstBody.items[0]).not.toHaveProperty("followerId");

    const second = await request(
      `/sellers/following?limit=1&cursor=${encodeURIComponent(firstBody.nextCursor)}`,
      buyerAId,
    );
    const secondBody = (await second.json()) as any;
    expect(second.status).toBe(200);
    expect(secondBody.items).toHaveLength(1);
    expect(secondBody.items[0].seller.id).not.toBe(
      firstBody.items[0].seller.id,
    );
    expect(secondBody.nextCursor).toBeNull();
  });

  it("partially updates event preferences and cannot mutate another user's follow", async () => {
    await prisma.shopFollow.create({
      data: { followerId: buyerAId, sellerId: targetSellerId },
    });

    const changed = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notifyNewProducts: false }),
      },
    );
    expect(changed.status).toBe(200);
    expect(await changed.json()).toMatchObject({
      preferences: {
        notifyNewProducts: false,
        notifyVouchers: true,
        emailEnabled: false,
      },
    });

    const otherUser = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerBId,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notifyVouchers: false }),
      },
    );
    expect(otherUser.status).toBe(404);
    expect(
      await prisma.shopFollow.findUnique({
        where: {
          followerId_sellerId: {
            followerId: buyerAId,
            sellerId: targetSellerId,
          },
        },
      }),
    ).toMatchObject({ notifyNewProducts: false, notifyVouchers: true });
  });

  it("rejects unknown preference fields", async () => {
    await prisma.shopFollow.create({
      data: { followerId: buyerAId, sellerId: targetSellerId },
    });
    const response = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followerId: buyerBId }),
      },
    );
    expect(response.status).toBe(400);
  });

  it("blocks self-follow without creating a row", async () => {
    const response = await request(
      `/sellers/${targetSellerId}/follow`,
      targetOwnerId,
      { method: "POST" },
    );
    const body = (await response.json()) as { code?: string };

    expect(response.status).toBe(400);
    expect(body.code).toBe("CANNOT_FOLLOW_OWN_SHOP");
    expect(await prisma.shopFollow.count()).toBe(0);
  });

  it("requires POST confirmation and preserves the follow when unsubscribing", async () => {
    await request("/sellers/" + targetSellerId + "/follow", buyerAId, {
      method: "POST",
    });
    const token = unsubscribeService.createToken(buyerAId, targetSellerId);

    const preview = await request(
      "/shop-follow-email/unsubscribe?token=" + encodeURIComponent(token),
    );
    expect(preview.status).toBe(200);
    expect(await preview.json()).toMatchObject({
      valid: true,
      emailEnabled: true,
      shopName: "Shop Follow Target",
    });
    expect(
      await prisma.shopFollow.findUnique({
        where: {
          followerId_sellerId: {
            followerId: buyerAId,
            sellerId: targetSellerId,
          },
        },
      }),
    ).toMatchObject({ emailEnabled: true });

    const confirmed = await request(
      "/shop-follow-email/unsubscribe",
      undefined,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      },
    );
    expect(confirmed.status).toBe(201);
    expect(await confirmed.json()).toMatchObject({ success: true });
    expect(
      await prisma.shopFollow.findUnique({
        where: {
          followerId_sellerId: {
            followerId: buyerAId,
            sellerId: targetSellerId,
          },
        },
      }),
    ).toMatchObject({ emailEnabled: false });

    const replay = await request("/shop-follow-email/unsubscribe", undefined, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    expect(replay.status).toBe(201);
    expect(await replay.json()).toMatchObject({ success: true });
    expect(
      await prisma.shopFollow.count({
        where: { followerId: buyerAId, sellerId: targetSellerId },
      }),
    ).toBe(1);
  });

  it("rejects a tampered unsubscribe token without changing the preference", async () => {
    await request("/sellers/" + targetSellerId + "/follow", buyerAId, {
      method: "POST",
    });
    const token = unsubscribeService.createToken(buyerAId, targetSellerId);
    const response = await request(
      "/shop-follow-email/unsubscribe?token=" + encodeURIComponent(token + "x"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ valid: false });
    expect(
      await prisma.shopFollow.findUnique({
        where: {
          followerId_sellerId: {
            followerId: buyerAId,
            sellerId: targetSellerId,
          },
        },
      }),
    ).toMatchObject({ emailEnabled: true });
  });

  it.each([
    SellerStatus.pending,
    SellerStatus.rejected,
    SellerStatus.suspended,
  ])("does not allow following a %s seller", async (status) => {
    await prisma.sellerProfile.update({
      where: { id: targetSellerId },
      data: { status },
    });

    const response = await request(
      `/sellers/${targetSellerId}/follow`,
      buyerAId,
      { method: "POST" },
    );
    expect(response.status).toBe(404);
    expect(await prisma.shopFollow.count()).toBe(0);
  });

  it("returns 404 for a missing seller", async () => {
    const response = await request("/sellers/missing-seller/follow", buyerAId, {
      method: "POST",
    });
    expect(response.status).toBe(404);
  });

  it("cascades follows when a follower or seller is hard-deleted", async () => {
    await prisma.shopFollow.create({
      data: { followerId: buyerAId, sellerId: targetSellerId },
    });
    await prisma.user.delete({ where: { id: buyerAId } });
    expect(await prisma.shopFollow.count()).toBe(0);

    await prisma.shopFollow.create({
      data: { followerId: buyerBId, sellerId: targetSellerId },
    });
    await prisma.sellerProfile.delete({ where: { id: targetSellerId } });
    expect(await prisma.shopFollow.count()).toBe(0);
  });
});
