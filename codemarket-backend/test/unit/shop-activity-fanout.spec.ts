import {
  ShopActivityEventStatus,
  ShopActivityEventType,
  UserEmailDeliveryType,
  UserNotificationType,
  UserStatus,
} from "@prisma/client";
import { ShopActivityEventService } from "../../src/notifications/shop-activity-event.service";
import { ShopActivityFanoutWorker } from "../../src/notifications/shop-activity-fanout.worker";

const publicProduct = {
  id: "product-1",
  sellerId: "seller-1",
  title: "Starter Kit",
  slug: "starter-kit",
  seller: { shopName: "Pho Dev" },
};

const follower = (id: string, followerId: string, emailEnabled = true) => ({
  id,
  followerId,
  notifyNewProducts: true,
  notifyVouchers: true,
  emailEnabled,
  follower: {
    email: `${followerId}@example.com`,
    emailVerified: true,
    status: UserStatus.active,
    deletedAt: null,
  },
});

describe("ShopActivityEventService", () => {
  it("creates exactly one durable event for a first-public product", async () => {
    const tx = {
      product: {
        findFirst: jest.fn().mockResolvedValue(publicProduct),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      shopActivityEvent: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const service = new ShopActivityEventService({} as never);
    const occurredAt = new Date("2026-09-08T08:00:00.000Z");

    await expect(
      service.captureProductFirstPublic(tx as never, "product-1", occurredAt),
    ).resolves.toBe(true);

    expect(tx.product.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ firstPublishedAt: null }),
        data: { firstPublishedAt: occurredAt },
      }),
    );
    expect(tx.shopActivityEvent.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          type: ShopActivityEventType.SHOP_NEW_PRODUCT,
          sellerId: "seller-1",
          productId: "product-1",
          idempotencyKey: "SHOP_NEW_PRODUCT:product-1",
          occurredAt,
        }),
      ],
      skipDuplicates: true,
    });
  });

  it("does not create a second product event when the durable marker loses the race", async () => {
    const tx = {
      product: {
        findFirst: jest.fn().mockResolvedValue(publicProduct),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      shopActivityEvent: { createMany: jest.fn() },
    };
    const service = new ShopActivityEventService({} as never);

    await expect(
      service.captureProductFirstPublic(tx as never, "product-1", new Date()),
    ).resolves.toBe(false);
    expect(tx.shopActivityEvent.createMany).not.toHaveBeenCalled();
  });

  it("captures products revealed by seller activation with three bounded DB calls", async () => {
    const products = [
      publicProduct,
      { ...publicProduct, id: "product-2", slug: "starter-kit-2" },
    ];
    const tx = {
      product: {
        findMany: jest.fn().mockResolvedValue(products),
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      shopActivityEvent: {
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    const service = new ShopActivityEventService({} as never);

    await expect(
      service.captureSellerProductsFirstPublic(
        tx as never,
        "seller-1",
        new Date(),
      ),
    ).resolves.toBe(2);

    expect(tx.product.findMany).toHaveBeenCalledTimes(1);
    expect(tx.product.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.shopActivityEvent.createMany).toHaveBeenCalledTimes(1);
  });

  it("keeps a scheduled voucher event-free before startsAt", async () => {
    const tx = {
      coupon: { findFirst: jest.fn().mockResolvedValue(null) },
      shopActivityEvent: { createMany: jest.fn() },
    };
    const service = new ShopActivityEventService({} as never);
    const observedAt = new Date("2026-09-08T08:00:00.000Z");

    await expect(
      service.captureVoucherFirstActive(tx as never, "voucher-1", observedAt),
    ).resolves.toBe(false);
    expect(tx.coupon.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          firstActiveAt: null,
          isActive: true,
          isPublic: true,
        }),
      }),
    );
    expect(tx.shopActivityEvent.createMany).not.toHaveBeenCalled();
  });

  it("creates one voucher event at first activation and not on reactivation", async () => {
    const voucher = {
      id: "voucher-1",
      code: "NEW20",
      startsAt: new Date("2026-09-08T08:00:00.000Z"),
      createdAt: new Date("2026-09-07T08:00:00.000Z"),
      product: {
        id: "product-1",
        sellerId: "seller-1",
        slug: "starter-kit",
        firstPublishedAt: new Date("2026-09-01T08:00:00.000Z"),
        seller: { shopName: "Pho Dev" },
      },
    };
    const tx = {
      coupon: {
        findFirst: jest.fn().mockResolvedValue(voucher),
        updateMany: jest
          .fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 0 }),
      },
      shopActivityEvent: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const service = new ShopActivityEventService({} as never);
    const observedAt = new Date("2026-09-08T08:00:05.000Z");

    await expect(
      service.captureVoucherFirstActive(tx as never, "voucher-1", observedAt),
    ).resolves.toBe(true);
    await expect(
      service.captureVoucherFirstActive(tx as never, "voucher-1", observedAt),
    ).resolves.toBe(false);

    expect(tx.shopActivityEvent.createMany).toHaveBeenCalledTimes(1);
    expect(tx.shopActivityEvent.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          type: ShopActivityEventType.SHOP_NEW_VOUCHER,
          voucherId: "voucher-1",
          occurredAt: voucher.startsAt,
          idempotencyKey: "SHOP_NEW_VOUCHER:voucher-1",
        }),
      ],
      skipDuplicates: true,
    });
  });
});

describe("ShopActivityFanoutWorker", () => {
  const event = {
    id: "event-1",
    type: ShopActivityEventType.SHOP_NEW_PRODUCT,
    sellerId: "seller-1",
    productId: "product-1",
    voucherId: null,
    sellerName: "Pho Dev",
    entityTitle: "Starter Kit",
    entitySlug: "starter-kit",
    occurredAt: new Date("2026-09-08T08:00:00.000Z"),
    emailFanoutEnabled: true,
    status: ShopActivityEventStatus.PROCESSING,
    lastProcessedFollowId: null,
    attempts: 1,
    maxAttempts: 8,
    seller: { userId: "owner-1" },
  };

  it("queries current eligible followers in a bounded seller-scoped batch", async () => {
    const createdAt = new Date("2026-09-08T08:01:00.000Z");
    const deliveryRows: any[] = [];
    const tx = {
      userEmailDelivery: {
        createMany: jest.fn(({ data }: any) => {
          deliveryRows.push(...data);
          return { count: data.length };
        }),
        findMany: jest.fn(({ where }: any) =>
          deliveryRows
            .filter((row) =>
              where.idempotencyKey.in.includes(row.idempotencyKey),
            )
            .map((row) => ({ id: row.id, userId: row.userId })),
        ),
      },
      shopFollowEmailDigestItem: {
        createMany: jest.fn(({ data }: any) => ({ count: data.length })),
      },
      userNotification: {
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
        findMany: jest.fn(({ where }: any) =>
          where.id.in.map((id: string, index: number) => ({
            id,
            userId: `follower-${index + 1}`,
            createdAt,
          })),
        ),
      },
      shopActivityEvent: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const prisma = {
      shopActivityEvent: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: event.id, status: ShopActivityEventStatus.PENDING },
          ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(event),
      },
      shopFollow: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            follower("follow-1", "follower-1"),
            follower("follow-2", "follower-2", false),
          ])
          .mockResolvedValueOnce([follower("follow-3", "follower-3")])
          .mockResolvedValueOnce([]),
      },
      $transaction: jest.fn((callback: any) => callback(tx)),
    };
    const events = { captureDueFirstPublicTransitions: jest.fn() };
    const notifications = { emitRealtime: jest.fn() };
    const config = { get: jest.fn().mockReturnValue(undefined) };
    const worker = new ShopActivityFanoutWorker(
      prisma as never,
      config as never,
      events as never,
      notifications as never,
    );

    await expect(worker.processOnce()).resolves.toBe(1);

    expect(prisma.shopFollow.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          sellerId: "seller-1",
          followerId: { not: "owner-1" },
          createdAt: { lte: event.occurredAt },
          notifyNewProducts: true,
          newProductsEnabledAt: { lte: event.occurredAt },
        },
        orderBy: { id: "asc" },
        take: 200,
      }),
    );
    expect(tx.userNotification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            userId: "follower-1",
            type: UserNotificationType.SHOP_NEW_PRODUCT,
            href: "/products/starter-kit",
            dedupeKey: "shop-activity:event-1:follower-1",
          }),
        ]),
        skipDuplicates: true,
      }),
    );
    expect(prisma.shopFollow.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({ id: { gt: "follow-2" } }),
      }),
    );
    expect(notifications.emitRealtime).toHaveBeenCalledTimes(2);
    expect(tx.userEmailDelivery.createMany).toHaveBeenCalledTimes(2);
    expect(tx.userEmailDelivery.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            userId: "follower-1",
            type: UserEmailDeliveryType.SHOP_ACTIVITY_DIGEST,
            entityType: "SELLER",
            entityId: "seller-1",
            idempotencyKey: expect.stringMatching(
              /^shop-digest:follower-1:seller-1:/,
            ),
          }),
        ]),
        skipDuplicates: true,
      }),
    );
    const queuedUsers = tx.userEmailDelivery.createMany.mock.calls.flatMap(
      ([call]) => call.data.map((row: { userId: string }) => row.userId),
    );
    expect(queuedUsers).toEqual(["follower-1", "follower-3"]);
  });

  it("succeeds cleanly when a shop has no eligible followers", async () => {
    const prisma = {
      shopActivityEvent: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: event.id, status: ShopActivityEventStatus.PENDING },
          ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(event),
      },
      shopFollow: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const notifications = { emitRealtime: jest.fn() };
    const worker = new ShopActivityFanoutWorker(
      prisma as never,
      { get: jest.fn() } as never,
      { captureDueFirstPublicTransitions: jest.fn() } as never,
      notifications as never,
    );

    await expect(worker.processOnce()).resolves.toBe(1);

    expect(prisma.shopActivityEvent.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ShopActivityEventStatus.SUCCEEDED,
        }),
      }),
    );
    expect(notifications.emitRealtime).not.toHaveBeenCalled();
  });

  it("filters voucher followers by preference in the bounded DB query", async () => {
    const voucherEvent = {
      ...event,
      type: ShopActivityEventType.SHOP_NEW_VOUCHER,
      productId: null,
      voucherId: "voucher-1",
    };
    const prisma = {
      shopActivityEvent: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: voucherEvent.id, status: ShopActivityEventStatus.PENDING },
          ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(voucherEvent),
      },
      shopFollow: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const worker = new ShopActivityFanoutWorker(
      prisma as never,
      { get: jest.fn() } as never,
      { captureDueFirstPublicTransitions: jest.fn() } as never,
      { emitRealtime: jest.fn() } as never,
    );

    await worker.processOnce();

    expect(prisma.shopFollow.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          notifyVouchers: true,
          vouchersEnabledAt: { lte: voucherEvent.occurredAt },
        }),
        take: 200,
      }),
    );
  });

  it("releases a failed event for a bounded-backoff retry", async () => {
    const tx = {
      userNotification: {
        createMany: jest.fn().mockRejectedValue(new Error("database busy")),
      },
    };
    const prisma = {
      shopActivityEvent: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: event.id, status: ShopActivityEventStatus.PENDING },
          ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(event),
      },
      shopFollow: {
        findMany: jest
          .fn()
          .mockResolvedValue([follower("follow-1", "follower-1")]),
      },
      $transaction: jest.fn((callback: any) => callback(tx)),
    };
    const worker = new ShopActivityFanoutWorker(
      prisma as never,
      { get: jest.fn() } as never,
      { captureDueFirstPublicTransitions: jest.fn() } as never,
      { emitRealtime: jest.fn() } as never,
    );

    await expect(worker.processOnce()).resolves.toBe(1);

    expect(prisma.shopActivityEvent.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ShopActivityEventStatus.PENDING,
          lastError: "database busy",
          lockedAt: null,
          lockedBy: null,
          nextAttemptAt: expect.any(Date),
        }),
      }),
    );
  });

  it("keeps recipient rows idempotent when a batch is retried", async () => {
    const rows: any[] = [];
    const emailRows: any[] = [];
    const digestItems: any[] = [];
    const tx = {
      userEmailDelivery: {
        createMany: jest.fn(({ data }: any) => {
          for (const row of data) {
            if (
              !emailRows.some(
                (item) => item.idempotencyKey === row.idempotencyKey,
              )
            ) {
              emailRows.push(row);
            }
          }
          return { count: data.length };
        }),
        findMany: jest.fn(({ where }: any) =>
          emailRows
            .filter((row) =>
              where.idempotencyKey.in.includes(row.idempotencyKey),
            )
            .map((row) => ({ id: row.id, userId: row.userId })),
        ),
      },
      shopFollowEmailDigestItem: {
        createMany: jest.fn(({ data }: any) => {
          for (const row of data) {
            if (
              !digestItems.some(
                (item) =>
                  item.userId === row.userId && item.eventId === row.eventId,
              )
            ) {
              digestItems.push(row);
            }
          }
          return { count: data.length };
        }),
      },
      userNotification: {
        createMany: jest.fn(({ data }: any) => {
          for (const row of data) {
            if (!rows.some((item) => item.dedupeKey === row.dedupeKey)) {
              rows.push({ ...row, createdAt: new Date() });
            }
          }
          return { count: rows.length };
        }),
        findMany: jest.fn(({ where }: any) =>
          rows.filter((row) => where.id.in.includes(row.id)),
        ),
      },
      shopActivityEvent: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const prisma = { $transaction: jest.fn((callback: any) => callback(tx)) };
    const worker = new ShopActivityFanoutWorker(
      prisma as never,
      { get: jest.fn() } as never,
      {} as never,
      {} as never,
    );
    const followers = [follower("follow-1", "follower-1")];

    await (worker as any).persistBatch(event, followers);
    await (worker as any).persistBatch(event, followers);

    expect(rows).toHaveLength(1);
    expect(rows[0].dedupeKey).toBe("shop-activity:event-1:follower-1");
    expect(emailRows).toHaveLength(1);
    expect(emailRows[0].idempotencyKey).toMatch(
      /^shop-digest:follower-1:seller-1:/,
    );
    expect(digestItems).toHaveLength(1);
    expect(digestItems[0]).toMatchObject({
      userId: "follower-1",
      eventId: "event-1",
      type: ShopActivityEventType.SHOP_NEW_PRODUCT,
    });
  });

  it("uses deterministic adjacent digest buckets at the exact window boundary", () => {
    const worker = new ShopActivityFanoutWorker(
      {} as never,
      { get: jest.fn().mockReturnValue(undefined) } as never,
      {} as never,
      {} as never,
    );

    const before = (worker as any).digestWindow(
      new Date("2026-09-08T09:59:59.999Z"),
    );
    const boundary = (worker as any).digestWindow(
      new Date("2026-09-08T10:00:00.000Z"),
    );

    expect(before.windowStartedAt.toISOString()).toBe(
      "2026-09-08T09:50:00.000Z",
    );
    expect(before.deliverAfter.toISOString()).toBe("2026-09-08T10:00:00.000Z");
    expect(boundary.windowStartedAt.toISOString()).toBe(
      "2026-09-08T10:00:00.000Z",
    );
    expect(boundary.deliverAfter.toISOString()).toBe(
      "2026-09-08T10:10:00.000Z",
    );
  });

  it("coalesces five concurrent events into five web rows and one durable digest", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-09-08T09:55:00.000Z"));
    const notifications: any[] = [];
    const deliveries: any[] = [];
    const digestItems: any[] = [];
    const tx = {
      userNotification: {
        createMany: jest.fn(({ data }: any) => {
          for (const row of data) {
            if (!notifications.some((item) => item.dedupeKey === row.dedupeKey))
              notifications.push({ ...row, createdAt: new Date() });
          }
          return { count: data.length };
        }),
        findMany: jest.fn(({ where }: any) =>
          notifications.filter((row) => where.id.in.includes(row.id)),
        ),
      },
      userEmailDelivery: {
        createMany: jest.fn(({ data }: any) => {
          for (const row of data) {
            if (
              !deliveries.some(
                (item) => item.idempotencyKey === row.idempotencyKey,
              )
            )
              deliveries.push(row);
          }
          return { count: data.length };
        }),
        findMany: jest.fn(({ where }: any) =>
          deliveries
            .filter((row) =>
              where.idempotencyKey.in.includes(row.idempotencyKey),
            )
            .map((row) => ({ id: row.id, userId: row.userId })),
        ),
      },
      shopFollowEmailDigestItem: {
        createMany: jest.fn(({ data }: any) => {
          for (const row of data) {
            if (
              !digestItems.some(
                (item) =>
                  item.userId === row.userId && item.eventId === row.eventId,
              )
            )
              digestItems.push(row);
          }
          return { count: data.length };
        }),
      },
      shopActivityEvent: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const worker = new ShopActivityFanoutWorker(
      { $transaction: jest.fn((callback: any) => callback(tx)) } as never,
      { get: jest.fn() } as never,
      {} as never,
      {} as never,
    );
    const followedByOneUser = [follower("follow-1", "follower-1")];

    try {
      await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
          (worker as any).persistBatch(
            {
              ...event,
              id: `event-${index + 1}`,
              productId: `product-${index + 1}`,
              entitySlug: `product-${index + 1}`,
            },
            followedByOneUser,
          ),
        ),
      );
    } finally {
      jest.useRealTimers();
    }

    expect(notifications).toHaveLength(5);
    expect(deliveries).toHaveLength(1);
    expect(digestItems).toHaveLength(5);
    expect(new Set(digestItems.map((item) => item.eventId)).size).toBe(5);
  });

  it("never enqueues email for pre-Phase-3 events", async () => {
    const tx = {
      userEmailDelivery: { createMany: jest.fn() },
      userNotification: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      shopActivityEvent: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const worker = new ShopActivityFanoutWorker(
      { $transaction: jest.fn((callback: any) => callback(tx)) } as never,
      { get: jest.fn() } as never,
      {} as never,
      {} as never,
    );

    await (worker as any).persistBatch(
      { ...event, emailFanoutEnabled: false },
      [follower("follow-1", "follower-1")],
    );

    expect(tx.userNotification.createMany).toHaveBeenCalledTimes(1);
    expect(tx.userEmailDelivery.createMany).not.toHaveBeenCalled();
  });
});
