import { UserNotificationPriority, UserNotificationType } from "@prisma/client";
import { UserNotificationService } from "../../src/notifications/user-notification.service";
import { RefundsService } from "../../src/refunds/refunds.service";

describe("transaction blocker regressions", () => {
  it.each([1, 10, 25, 50])(
    "links %i late-payment refunds with a fixed number of database calls",
    async (itemCount) => {
      const refunds = Array.from({ length: itemCount }, (_, index) => ({
        id: `refund-${index}`,
        orderItemId: `item-${index}`,
        sellerId: `seller-${index % 3}`,
      }));
      const transactions = refunds.map((refund, index) => ({
        id: `transaction-${index}`,
        orderItemId: refund.orderItemId,
        sellerId: refund.sellerId,
        netAmount: 90_000 + index,
        platformFee: 10_000,
      }));
      const tx = {
        refund: {
          findMany: jest.fn().mockResolvedValue(refunds),
          findUnique: jest.fn(),
          update: jest.fn(),
        },
        sellerTransaction: {
          findMany: jest.fn().mockResolvedValue(transactions),
          findUnique: jest.fn(),
        },
        $executeRaw: jest.fn().mockResolvedValue(itemCount),
      };
      const service = new RefundsService({} as never, {} as never);

      await service.attachLatePaymentSellerTransactions(tx, "order-1");

      expect(tx.refund.findMany).toHaveBeenCalledTimes(1);
      expect(tx.sellerTransaction.findMany).toHaveBeenCalledTimes(1);
      expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
      expect(tx.refund.findUnique).not.toHaveBeenCalled();
      expect(tx.refund.update).not.toHaveBeenCalled();
      expect(tx.sellerTransaction.findUnique).not.toHaveBeenCalled();
    },
  );
});

describe("notification batch idempotency", () => {
  it("repairs an email enqueue that failed after the notification was committed", async () => {
    const records: any[] = [];
    const client = {
      userNotification: {
        findMany: jest.fn(async ({ where }: any) => {
          if (where.dedupeKey) {
            return records
              .filter((record) => where.dedupeKey.in.includes(record.dedupeKey))
              .map((record) => ({ dedupeKey: record.dedupeKey }));
          }
          return records.filter((record) => where.id.in.includes(record.id));
        }),
        createMany: jest.fn(async ({ data }: any) => {
          records.push(
            ...data.map((item: any) => ({
              ...item,
              readAt: null,
              createdAt: new Date(),
              updatedAt: new Date(),
            })),
          );
          return { count: data.length };
        }),
      },
    };
    const emailDelivery = {
      enqueueFromNotifications: jest
        .fn()
        .mockRejectedValueOnce(new Error("injected email enqueue failure"))
        .mockResolvedValueOnce(undefined),
    };
    const service = new UserNotificationService(
      client as never,
      undefined,
      emailDelivery as never,
    );
    const input = {
      userId: "user-1",
      type: UserNotificationType.ORDER_PAID,
      title: "Paid",
      message: "Order paid",
      priority: UserNotificationPriority.NORMAL,
      dedupeKey: "order-paid:email-repair",
    };

    await expect((service as any).notifyMany([input], client)).rejects.toThrow(
      "injected email enqueue failure",
    );
    expect(records).toHaveLength(1);

    await expect(
      (service as any).notifyMany([input], client),
    ).resolves.toEqual([]);
    expect(records).toHaveLength(1);
    expect(emailDelivery.enqueueFromNotifications).toHaveBeenCalledTimes(2);
  });

  it("returns one row while retrying the idempotent email enqueue after a concurrent writer", async () => {
    const records: any[] = [];
    const client = {
      userNotification: {
        findMany: jest.fn(async ({ where }: any) => {
          if (where.dedupeKey) {
            return records
              .filter((record) => where.dedupeKey.in.includes(record.dedupeKey))
              .map((record) => ({ dedupeKey: record.dedupeKey }));
          }
          return records.filter((record) => where.id.in.includes(record.id));
        }),
        createMany: jest.fn(async ({ data }: any) => {
          let count = 0;
          for (const item of data) {
            if (
              item.dedupeKey &&
              records.some((record) => record.dedupeKey === item.dedupeKey)
            ) {
              continue;
            }
            records.push({
              ...item,
              readAt: null,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
            count += 1;
          }
          return { count };
        }),
      },
    };
    const emailDelivery = {
      enqueueFromNotifications: jest.fn().mockResolvedValue(undefined),
    };
    const service = new UserNotificationService(
      client as never,
      undefined,
      emailDelivery as never,
    );
    const input = {
      userId: "user-1",
      type: UserNotificationType.ORDER_PAID,
      title: "Paid",
      message: "Order paid",
      priority: UserNotificationPriority.NORMAL,
      dedupeKey: "order-paid:1",
    };

    const results = await Promise.all([
      (service as any).notifyMany([input], client),
      (service as any).notifyMany([input], client),
    ]);

    expect(records).toHaveLength(1);
    expect(results.flat()).toHaveLength(1);
    expect(emailDelivery.enqueueFromNotifications).toHaveBeenCalledTimes(2);
    expect(emailDelivery.enqueueFromNotifications).toHaveBeenCalledWith(
      [input],
      client,
    );
  });
});
