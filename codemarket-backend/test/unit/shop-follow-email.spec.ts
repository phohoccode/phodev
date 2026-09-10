import {
  SellerStatus,
  ShopActivityEventType,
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
  it("renders a bounded mixed digest with escaped item content", async () => {
    const mail = new MailService(config as never);
    const send = jest.spyOn(mail as any, "send").mockResolvedValue(undefined);

    await mail.sendShopFollowDigestEmail({
      to: "buyer@example.com",
      name: "Buyer",
      shopName: "Pho Dev",
      sellerSlug: "pho-dev",
      items: [
        {
          type: "SHOP_NEW_PRODUCT",
          title: "<script>Starter Kit</script>",
          href: "/products/starter-kit",
        },
        {
          type: "SHOP_NEW_VOUCHER",
          title: "SAVE20",
          href: "/products/starter-kit",
        },
      ],
      totalCount: 5,
      unsubscribeToken: "signed-token",
    });

    const payload = send.mock.calls[0][0] as {
      subject: string;
      text: string;
      html: string;
    };
    expect(payload.subject).toBe("Pho Dev vừa có 5 cập nhật mới");
    expect(payload.html).toContain("Sản phẩm mới");
    expect(payload.html).toContain("Ưu đãi mới");
    expect(payload.html).toContain("Và 3 cập nhật khác");
    expect(payload.html).toContain("Quản lý cài đặt thông báo");
    expect(payload.html).toContain("https://phodev.store/sellers/pho-dev");
    expect(payload.html).toContain(
      "https://phodev.store/dashboard/settings/notifications",
    );
    expect(payload.html).not.toContain("<script>Starter Kit</script>");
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
    sendStartedAt: null,
    sendAttemptId: null,
    messageId: null,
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
                  type: selectedDelivery.type,
                  sendStartedAt: selectedDelivery.sendStartedAt,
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
      shopFollowEmailDigestItem: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const mail = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendShopFollowEmail: jest.fn(async (_payload: any, options: any) => {
        await options.beforeSend();
        return {
          messageId: options.messageId,
          acceptedCount: 1,
          rejectedCount: 0,
        };
      }),
      sendShopFollowDigestEmail: jest.fn(),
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

  function setupDigest(options?: {
    followed?: boolean;
    emailEnabled?: boolean;
    notifyProducts?: boolean;
    notifyVouchers?: boolean;
    productAvailable?: boolean;
    voucherAvailable?: boolean;
    onlyProduct?: boolean;
  }) {
    const digestDelivery = {
      ...shopDelivery,
      id: "digest-1",
      type: UserEmailDeliveryType.SHOP_ACTIVITY_DIGEST,
      entityType: "SELLER",
      entityId: "seller-1",
      idempotencyKey: "shop-digest:user-1:seller-1:1788940800000",
      payload: {
        version: 2,
        sellerId: "seller-1",
        sellerName: "Pho Dev",
        windowStartedAt: "2026-09-09T08:00:00.000Z",
        deliverAfter: "2026-09-09T08:10:00.000Z",
      },
    };
    const followed = options?.followed ?? true;
    const prisma = {
      userEmailDelivery: {
        findMany: jest.fn((args: any) =>
          args.include
            ? Promise.resolve([digestDelivery])
            : Promise.resolve([
                {
                  id: digestDelivery.id,
                  status: UserEmailDeliveryStatus.PENDING,
                  type: digestDelivery.type,
                  sendStartedAt: null,
                },
              ]),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      shopFollow: {
        findMany: jest.fn().mockResolvedValue(
          followed
            ? [
                {
                  followerId: "user-1",
                  sellerId: "seller-1",
                  notifyNewProducts: options?.notifyProducts ?? true,
                  notifyVouchers: options?.notifyVouchers ?? true,
                  newProductsEnabledAt: new Date("2026-09-09T07:00:00.000Z"),
                  vouchersEnabledAt: new Date("2026-09-09T07:00:00.000Z"),
                  emailEnabled: options?.emailEnabled ?? true,
                  createdAt: new Date("2026-09-09T07:00:00.000Z"),
                  seller: {
                    slug: "pho-dev",
                    shopName: "Pho Dev",
                    status: SellerStatus.approved,
                    deletedAt: null,
                  },
                },
              ]
            : [],
        ),
      },
      shopFollowEmailDigestItem: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "item-1",
            deliveryId: "digest-1",
            type: ShopActivityEventType.SHOP_NEW_PRODUCT,
            sellerId: "seller-1",
            productId: "product-1",
            voucherId: null,
            entityTitle: "Starter Kit",
            entitySlug: "starter-kit",
            occurredAt: new Date("2026-09-09T08:01:00.000Z"),
          },
          ...(options?.onlyProduct
            ? []
            : [
                {
                  id: "item-2",
                  deliveryId: "digest-1",
                  type: ShopActivityEventType.SHOP_NEW_VOUCHER,
                  sellerId: "seller-1",
                  productId: null,
                  voucherId: "voucher-1",
                  entityTitle: "SAVE20",
                  entitySlug: "starter-kit",
                  occurredAt: new Date("2026-09-09T08:02:00.000Z"),
                },
              ]),
        ]),
      },
      product: {
        findMany: jest.fn().mockResolvedValue(
          options?.productAvailable === false
            ? []
            : [
                {
                  id: "product-1",
                  title: "Starter Kit",
                  slug: "starter-kit",
                },
              ],
        ),
      },
      coupon: {
        findMany: jest.fn().mockResolvedValue(
          options?.voucherAvailable === false
            ? []
            : [
                {
                  id: "voucher-1",
                  code: "SAVE20",
                  name: "Save 20%",
                  product: { slug: "starter-kit" },
                },
              ],
        ),
      },
    };
    const mail = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendShopFollowEmail: jest.fn(),
      sendShopFollowDigestEmail: jest.fn(
        async (_payload: any, sendOptions: any) => {
          await sendOptions.beforeSend();
          return {
            messageId: sendOptions.messageId,
            acceptedCount: 1,
            rejectedCount: 0,
          };
        },
      ),
      sendNotificationEmail: jest.fn(),
    };
    return {
      prisma,
      mail,
      worker: new UserEmailDeliveryWorker(
        prisma as never,
        config as never,
        mail as never,
        { createToken: jest.fn().mockReturnValue("signed-token") } as never,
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
      expect.objectContaining({
        messageId: "<user-email-delivery.delivery-shop-1@phodev.store>",
        beforeSend: expect.any(Function),
      }),
    );
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sendStartedAt: expect.any(Date),
          sendAttemptId: expect.any(String),
          messageId: "<user-email-delivery.delivery-shop-1@phodev.store>",
        }),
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

  it("sends one mixed Product and Voucher digest after batched revalidation", async () => {
    const { worker, prisma, mail } = setupDigest();

    await worker.processOnce();

    expect(prisma.shopFollow.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.product.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.coupon.findMany).toHaveBeenCalledTimes(1);
    expect(mail.sendShopFollowDigestEmail).toHaveBeenCalledTimes(1);
    expect(mail.sendShopFollowDigestEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        shopName: "Pho Dev",
        sellerSlug: "pho-dev",
        totalCount: 2,
        items: [
          expect.objectContaining({ type: "SHOP_NEW_PRODUCT" }),
          expect.objectContaining({ type: "SHOP_NEW_VOUCHER" }),
        ],
      }),
      expect.objectContaining({
        messageId: "<user-email-delivery.digest-1@phodev.store>",
      }),
    );
  });

  it("sends one digest delivery for one eligible Product", async () => {
    const { worker, mail } = setupDigest({ onlyProduct: true });

    await worker.processOnce();

    expect(mail.sendShopFollowDigestEmail).toHaveBeenCalledTimes(1);
    expect(mail.sendShopFollowDigestEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        totalCount: 1,
        items: [expect.objectContaining({ type: "SHOP_NEW_PRODUCT" })],
      }),
      expect.any(Object),
    );
  });

  it.each([
    ["SHOP_UNFOLLOWED", { followed: false }],
    ["SHOP_EMAIL_DISABLED", { emailEnabled: false }],
  ])("skips a ready digest when %s", async (reason, options) => {
    const { worker, prisma, mail } = setupDigest(options);

    await worker.processOnce();

    expect(mail.sendShopFollowDigestEmail).not.toHaveBeenCalled();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: reason,
        }),
      }),
    );
  });

  it("removes a disabled Product category while retaining Voucher content", async () => {
    const { worker, mail } = setupDigest({ notifyProducts: false });

    await worker.processOnce();

    expect(mail.sendShopFollowDigestEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        totalCount: 1,
        items: [expect.objectContaining({ type: "SHOP_NEW_VOUCHER" })],
      }),
      expect.any(Object),
    );
  });

  it("does not invoke SMTP when all digest entities are invalid", async () => {
    const { worker, prisma, mail } = setupDigest({
      productAvailable: false,
      voucherAvailable: false,
    });

    await worker.processOnce();

    expect(mail.sendShopFollowDigestEmail).not.toHaveBeenCalled();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: "NO_ELIGIBLE_DIGEST_ITEMS",
        }),
      }),
    );
  });

  it("allows a normal retry when rendering fails before SMTP starts", async () => {
    const { worker, prisma, mail } = setup(true);
    mail.sendShopFollowEmail.mockRejectedValueOnce(
      new Error("template render failed"),
    );

    await worker.processOnce();

    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.PENDING,
          lastError: "template render failed",
        }),
      }),
    );
    expect(
      prisma.userEmailDelivery.updateMany.mock.calls.some(
        ([call]: any[]) => call.data.sendStartedAt instanceof Date,
      ),
    ).toBe(false);
  });

  it("does not resend a stale Shop delivery whose SMTP attempt had started", async () => {
    const staleDelivery = {
      ...shopDelivery,
      sendStartedAt: new Date("2026-09-09T08:01:00.000Z"),
      sendAttemptId: "attempt-1",
      messageId: "<user-email-delivery.delivery-shop-1@phodev.store>",
    };
    const { worker, prisma, mail } = setup(true, true, staleDelivery);
    prisma.userEmailDelivery.findMany.mockImplementation((args: any) =>
      args.include
        ? Promise.resolve([staleDelivery])
        : Promise.resolve([
            {
              id: staleDelivery.id,
              status: UserEmailDeliveryStatus.PROCESSING,
              type: staleDelivery.type,
              sendStartedAt: staleDelivery.sendStartedAt,
            },
          ]),
    );

    await expect(worker.processOnce()).resolves.toBe(0);

    expect(mail.sendShopFollowEmail).not.toHaveBeenCalled();
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: "AMBIGUOUS_SEND_OUTCOME",
        }),
      }),
    );
  });

  it("reclaims and sends a stale Shop delivery when SMTP never started", async () => {
    const { worker, prisma, mail } = setup(true);
    prisma.userEmailDelivery.findMany.mockImplementation((args: any) =>
      args.include
        ? Promise.resolve([shopDelivery])
        : Promise.resolve([
            {
              id: shopDelivery.id,
              status: UserEmailDeliveryStatus.PROCESSING,
              type: shopDelivery.type,
              sendStartedAt: null,
            },
          ]),
    );

    await expect(worker.processOnce()).resolves.toBe(1);

    expect(mail.sendShopFollowEmail).toHaveBeenCalledTimes(1);
    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.SENT,
        }),
      }),
    );
  });

  it("uses the same Message-ID after a definite non-acceptance retry", async () => {
    const { worker, mail } = setup(true);
    const rejected = Object.assign(new Error("450 rejected"), {
      deliveryOutcome: "NOT_ACCEPTED",
    });
    mail.sendShopFollowEmail
      .mockImplementationOnce(async (_payload: any, options: any) => {
        await options.beforeSend();
        throw rejected;
      })
      .mockImplementationOnce(async (_payload: any, options: any) => {
        await options.beforeSend();
        return {
          messageId: options.messageId,
          acceptedCount: 1,
          rejectedCount: 0,
        };
      });

    await worker.processOnce();
    await worker.processOnce();

    const firstOptions = mail.sendShopFollowEmail.mock.calls[0][1];
    const secondOptions = mail.sendShopFollowEmail.mock.calls[1][1];
    expect(firstOptions.messageId).toBe(
      "<user-email-delivery.delivery-shop-1@phodev.store>",
    );
    expect(secondOptions.messageId).toBe(firstOptions.messageId);
  });

  it("keeps transactional retry semantics after an ambiguous transport error", async () => {
    const transactionalDelivery = {
      ...shopDelivery,
      type: UserEmailDeliveryType.ORDER_PAID,
      entityType: "ORDER",
      payload: {
        title: "Order paid",
        message: "Your order is ready",
        href: "/account/orders/order-1",
      },
    };
    const { worker, prisma, mail } = setup(true, true, transactionalDelivery);
    mail.sendNotificationEmail.mockImplementation(
      async (_payload: any, options: any) => {
        await options.beforeSend();
        throw new Error("connection closed");
      },
    );

    await worker.processOnce();

    expect(prisma.userEmailDelivery.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: UserEmailDeliveryStatus.PENDING,
          lastError: "connection closed",
        }),
      }),
    );
  });
});
