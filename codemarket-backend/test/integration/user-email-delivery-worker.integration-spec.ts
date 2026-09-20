import {
  UserEmailDeliveryStatus,
  UserEmailDeliveryType,
  UserStatus,
} from "@prisma/client";
import { UserEmailDeliveryWorker } from "../../src/notifications/user-email-delivery.worker";

describe("UserEmailDeliveryWorker reliability", () => {
  const config = {
    get: jest.fn(
      (key: string) =>
        (
          ({
            NODE_ENV: "test",
            USER_EMAIL_DELIVERY_MAX_ATTEMPTS: "3",
            USER_EMAIL_DELIVERY_RETRY_BACKOFF_MS: "0,0,0",
          }) as Record<string, string>
        )[key],
    ),
  };
  const delivery = (overrides: Record<string, unknown> = {}) => ({
    id: "delivery-1",
    userId: "user-1",
    type: UserEmailDeliveryType.NEW_SALE,
    status: UserEmailDeliveryStatus.PENDING,
    attempts: 0,
    nextAttemptAt: new Date(),
    lockedAt: null,
    lockedBy: null,
    lastError: null,
    sentAt: null,
    payload: { title: "New sale", message: "A sale", href: "/seller/orders" },
    user: {
      email: "seller@example.com",
      emailVerified: true,
      fullName: "Seller",
      username: "seller",
      deletedAt: null,
      status: UserStatus.active,
    },
    ...overrides,
  });
  function setup(
    overrides: {
      attempts?: number;
      status?: UserEmailDeliveryStatus;
      lockedAt?: Date | null;
    } = {},
  ) {
    const state = delivery({
      attempts: overrides.attempts ?? 0,
      status: overrides.status ?? UserEmailDeliveryStatus.PENDING,
      lockedAt: overrides.lockedAt ?? null,
    });
    const prisma: any = {
      userEmailDelivery: {
        findMany: jest.fn((args: any) =>
          args.include
            ? Promise.resolve([state])
            : Promise.resolve([{ id: state.id, status: state.status }]),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const mail = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendNotificationEmail: jest.fn().mockResolvedValue({
        acceptedCount: 1,
        rejectedCount: 0,
      }),
      sendShopFollowEmail: jest.fn().mockResolvedValue({
        acceptedCount: 1,
        rejectedCount: 0,
      }),
    };
    const unsubscribe = { createToken: jest.fn().mockReturnValue("token") };
    return {
      worker: new UserEmailDeliveryWorker(
        prisma,
        config as any,
        mail as any,
        unsubscribe as any,
      ),
      prisma,
      mail,
      state,
    };
  }

  it("moves claimed delivery to SENT after SMTP success", async () => {
    const { worker, prisma, mail } = setup();
    await worker.processOnce();
    expect(mail.sendNotificationEmail).toHaveBeenCalledTimes(1);
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: UserEmailDeliveryStatus.SENT }),
      }),
    );
  });

  it("schedules retry for transient SMTP failure", async () => {
    const { worker, prisma, mail } = setup();
    mail.sendNotificationEmail.mockRejectedValueOnce(
      new Error("temporary timeout password=secret"),
    );
    await worker.processOnce();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.PENDING,
          nextAttemptAt: expect.any(Date),
          lastError: "temporary timeout password=[REDACTED]",
        }),
      }),
    );
  });

  it("marks delivery FAILED after max attempts", async () => {
    const { worker, prisma, mail } = setup({ attempts: 3 });
    mail.sendNotificationEmail.mockRejectedValueOnce(
      new Error("permanent failure"),
    );
    await worker.processOnce();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.FAILED,
          lastError: "permanent failure",
        }),
      }),
    );
  });

  it("skips unavailable recipient and recovers stale processing", async () => {
    const stale = new Date(Date.now() - 300_000);
    const { worker, prisma } = setup({
      status: UserEmailDeliveryStatus.PROCESSING,
      lockedAt: stale,
    });
    const unavailable = delivery({
      status: UserEmailDeliveryStatus.PROCESSING,
      lockedAt: stale,
      user: {
        email: "",
        emailVerified: false,
        fullName: null,
        username: null,
        deletedAt: null,
        status: UserStatus.active,
      },
    });
    prisma.userEmailDelivery.findMany.mockImplementation((args: any) =>
      args.include
        ? Promise.resolve([unavailable])
        : Promise.resolve([{ id: unavailable.id, status: unavailable.status }]),
    );
    await worker.processOnce();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
        }),
      }),
    );
  });

  it("allows only one concurrent claim", async () => {
    const first = setup();
    const second = first;
    first.prisma.userEmailDelivery.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    await Promise.all([
      first.worker.processOnce(),
      second.worker.processOnce(),
    ]);
    expect(first.mail.sendNotificationEmail).toHaveBeenCalledTimes(1);
  });
});
