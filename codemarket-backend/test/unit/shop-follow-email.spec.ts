import {
  UserEmailDeliveryStatus,
  UserEmailDeliveryType,
  UserStatus,
} from "@prisma/client";
import { MailService } from "../../src/auth/mail.service";
import { ShopFollowEmailUnsubscribeService } from "../../src/notifications/shop-follow-email-unsubscribe.service";
import { UserEmailDeliveryWorker } from "../../src/notifications/user-email-delivery.worker";

const config = {
  get: jest.fn((key: string) => {
    const values: Record<string, string> = {
      NODE_ENV: "test",
      JWT_ACCESS_SECRET: "test-secret-at-least-32-characters",
      FRONTEND_URL: "https://phodev.store",
      APP_NAME: "PHODEV.STORE",
    };
    return values[key];
  }),
};

describe("Shop follow email unsubscribe", () => {
  it("previews without mutation and disables only the signed follow idempotently", async () => {
    const prisma = {
      shopFollow: {
        findUnique: jest.fn().mockResolvedValue({
          emailEnabled: true,
          seller: { shopName: "Pho Dev" },
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const service = new ShopFollowEmailUnsubscribeService(
      prisma as never,
      config as never,
    );
    const token = service.createToken("user-1", "seller-1");

    await expect(service.preview(token)).resolves.toEqual({
      valid: true,
      shopName: "Pho Dev",
      emailEnabled: true,
    });
    expect(prisma.shopFollow.updateMany).not.toHaveBeenCalled();
    await expect(service.unsubscribe(token)).resolves.toMatchObject({
      success: true,
      shopName: "Pho Dev",
    });
    await expect(service.unsubscribe(token)).resolves.toMatchObject({
      success: true,
    });
    expect(prisma.shopFollow.updateMany).toHaveBeenCalledTimes(2);
    expect(prisma.shopFollow.updateMany).toHaveBeenLastCalledWith({
      where: { followerId: "user-1", sellerId: "seller-1" },
      data: { emailEnabled: false },
    });
  });

  it("rejects a tampered token before reading follow data", async () => {
    const prisma = {
      shopFollow: { findUnique: jest.fn(), updateMany: jest.fn() },
    };
    const service = new ShopFollowEmailUnsubscribeService(
      prisma as never,
      config as never,
    );
    const token = service.createToken("user-1", "seller-1");

    await expect(service.preview(`${token}x`)).resolves.toEqual({
      valid: false,
    });
    expect(prisma.shopFollow.findUnique).not.toHaveBeenCalled();
    expect(prisma.shopFollow.updateMany).not.toHaveBeenCalled();
  });
});

describe("Shop follow email template", () => {
  it("uses canonical absolute links and escapes seller-controlled HTML", async () => {
    const mail = new MailService(config as never);
    const send = jest.spyOn(mail as any, "send").mockResolvedValue(undefined);

    await mail.sendShopFollowEmail({
      to: "buyer@example.com",
      name: "Buyer",
      type: "SHOP_NEW_PRODUCT",
      shopName: "<script>alert(1)</script>",
      entityTitle: "<img src=x onerror=alert(1)>",
      href: "/products/safe-slug",
      unsubscribeToken: "signed.token/value",
    });

    const payload = send.mock.calls[0][0] as {
      subject: string;
      text: string;
      html: string;
    };
    expect(payload.html).not.toContain("<script>");
    expect(payload.html).not.toContain("<img src=x");
    expect(payload.html).toContain("&lt;script&gt;");
    expect(payload.html).toContain("https://phodev.store/products/safe-slug");
    expect(payload.html).toContain(
      "https://phodev.store/unsubscribe/shop-follow?token=signed.token%2Fvalue",
    );
    expect(payload.text).toContain("Tắt email từ gian hàng này:");
  });

  it("renders voucher-specific Vietnamese copy and CTA", async () => {
    const mail = new MailService(config as never);
    const send = jest.spyOn(mail as any, "send").mockResolvedValue(undefined);

    await mail.sendShopFollowEmail({
      to: "buyer@example.com",
      type: "SHOP_NEW_VOUCHER",
      shopName: "Pho Dev",
      entityTitle: "SAVE20",
      href: "/products/starter-kit",
      unsubscribeToken: "signed-token",
    });

    const payload = send.mock.calls[0][0] as {
      subject: string;
      text: string;
      html: string;
    };
    expect(payload.subject).toBe("Pho Dev vừa có ưu đãi mới");
    expect(payload.text).toContain("Voucher mới: SAVE20");
    expect(payload.html).toContain("Xem ưu đãi");
    expect(payload.html).toContain("Tắt email từ gian hàng này");
  });
});

describe("Shop follow email worker revalidation", () => {
  const shopDelivery = {
    id: "delivery-shop-1",
    userId: "user-1",
    type: UserEmailDeliveryType.SHOP_NEW_PRODUCT,
    entityType: "PRODUCT",
    entityId: "product-1",
    idempotencyKey: "SHOP_NEW_PRODUCT:event-1:user-1",
    status: UserEmailDeliveryStatus.PROCESSING,
    attempts: 1,
    nextAttemptAt: new Date(),
    lockedAt: new Date(),
    lockedBy: "worker",
    lastError: null,
    sentAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    payload: {
      version: 1,
      eventId: "event-1",
      occurredAt: "2026-09-09T08:00:00.000Z",
      sellerId: "seller-1",
      sellerName: "Pho Dev",
      entityTitle: "Starter Kit",
      entitySlug: "starter-kit",
      productId: "product-1",
      voucherId: null,
      href: "/products/starter-kit",
    },
    user: {
      email: "buyer@example.com",
      emailVerified: true,
      fullName: "Buyer",
      username: "buyer",
      deletedAt: null,
      status: UserStatus.active,
    },
  };

  function setup(
    emailEnabled: boolean,
    productAvailable = true,
    selectedDelivery: any = shopDelivery,
    voucherAvailable = false,
  ) {
    const prisma = {
      userEmailDelivery: {
        findMany: jest.fn((args: any) =>
          args.include
            ? Promise.resolve([selectedDelivery])
            : Promise.resolve([
                {
                  id: selectedDelivery.id,
                  status: UserEmailDeliveryStatus.PENDING,
                },
              ]),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      shopFollow: {
        findMany: jest.fn().mockResolvedValue([
          {
            followerId: "user-1",
            sellerId: "seller-1",
            notifyNewProducts: true,
            notifyVouchers: true,
            newProductsEnabledAt: new Date("2026-09-09T07:00:00.000Z"),
            vouchersEnabledAt: new Date("2026-09-09T07:00:00.000Z"),
            emailEnabled,
            createdAt: new Date("2026-09-09T07:00:00.000Z"),
          },
        ]),
      },
      product: {
        findMany: jest
          .fn()
          .mockResolvedValue(productAvailable ? [{ id: "product-1" }] : []),
      },
      coupon: {
        findMany: jest
          .fn()
          .mockResolvedValue(voucherAvailable ? [{ id: "voucher-1" }] : []),
      },
    };
    const mail = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendShopFollowEmail: jest.fn().mockResolvedValue(undefined),
      sendNotificationEmail: jest.fn(),
    };
    const unsubscribe = {
      createToken: jest.fn().mockReturnValue("signed-token"),
    };
    return {
      prisma,
      mail,
      worker: new UserEmailDeliveryWorker(
        prisma as never,
        config as never,
        mail as never,
        unsubscribe as never,
      ),
    };
  }

  it("batch-revalidates and sends an eligible product delivery", async () => {
    const { worker, prisma, mail } = setup(true);
    await expect(worker.processOnce()).resolves.toBe(1);
    expect(prisma.shopFollow.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.product.findMany).toHaveBeenCalledTimes(1);
    expect(mail.sendShopFollowEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "SHOP_NEW_PRODUCT",
        href: "/products/starter-kit",
        unsubscribeToken: "signed-token",
      }),
    );
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SENT,
        }),
      }),
    );
  });

  it.each([
    ["SHOP_EMAIL_DISABLED", false, true],
    ["ENTITY_UNAVAILABLE", true, false],
  ])("skips SMTP with reason %s", async (reason, emailEnabled, available) => {
    const { worker, prisma, mail } = setup(emailEnabled, available);
    await worker.processOnce();
    expect(mail.sendShopFollowEmail).not.toHaveBeenCalled();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: reason,
        }),
      }),
    );
  });

  it("skips an expired voucher before SMTP", async () => {
    const voucherDelivery = {
      ...shopDelivery,
      type: UserEmailDeliveryType.SHOP_NEW_VOUCHER,
      entityType: "VOUCHER",
      entityId: "voucher-1",
      payload: {
        ...shopDelivery.payload,
        productId: "product-1",
        voucherId: "voucher-1",
      },
    };
    const { worker, prisma, mail } = setup(true, true, voucherDelivery, false);

    await worker.processOnce();

    expect(prisma.coupon.findMany).toHaveBeenCalledTimes(1);
    expect(mail.sendShopFollowEmail).not.toHaveBeenCalled();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: "ENTITY_UNAVAILABLE",
        }),
      }),
    );
  });

  it("skips a queued product email after product notifications are disabled", async () => {
    const { worker, prisma, mail } = setup(true);
    prisma.shopFollow.findMany.mockResolvedValue([
      {
        followerId: "user-1",
        sellerId: "seller-1",
        notifyNewProducts: false,
        notifyVouchers: true,
        newProductsEnabledAt: null,
        vouchersEnabledAt: new Date("2026-09-09T07:00:00.000Z"),
        emailEnabled: true,
        createdAt: new Date("2026-09-09T07:00:00.000Z"),
      },
    ]);

    await worker.processOnce();

    expect(mail.sendShopFollowEmail).not.toHaveBeenCalled();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: "SHOP_PRODUCT_NOTIFICATIONS_DISABLED",
        }),
      }),
    );
  });

  it("does not send an old product event after the preference is re-enabled", async () => {
    const { worker, prisma, mail } = setup(true);
    prisma.shopFollow.findMany.mockResolvedValue([
      {
        followerId: "user-1",
        sellerId: "seller-1",
        notifyNewProducts: true,
        notifyVouchers: true,
        newProductsEnabledAt: new Date("2026-09-09T09:00:00.000Z"),
        vouchersEnabledAt: new Date("2026-09-09T07:00:00.000Z"),
        emailEnabled: true,
        createdAt: new Date("2026-09-09T07:00:00.000Z"),
      },
    ]);

    await worker.processOnce();

    expect(mail.sendShopFollowEmail).not.toHaveBeenCalled();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: "SHOP_PRODUCT_NOT_ENABLED_AT_EVENT",
        }),
      }),
    );
  });
});
