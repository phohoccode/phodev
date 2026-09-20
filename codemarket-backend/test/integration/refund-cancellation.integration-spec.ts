import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  CouponRedemptionStatus,
  CouponType,
  DisputeReason,
  DisputeStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductStatus,
  PayoutRequestStatus,
  RefundMethod,
  RefundSource,
  RefundStatus,
  RefundWalletStatus,
  RoleName,
  SellerStatus,
  SellerTransactionStatus,
  SellerTransactionType,
} from "@prisma/client";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { CouponsService } from "../../src/coupons/coupons.service";
import { DownloadsService } from "../../src/downloads/downloads.service";
import { UserEmailDeliveryService } from "../../src/notifications/user-email-delivery.service";
import { UserNotificationService } from "../../src/notifications/user-notification.service";
import { PaymentsService } from "../../src/payments/payments.service";
import { OrdersService } from "../../src/orders/orders.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { AdminRefundsController } from "../../src/refunds/refunds.controller";
import { RefundsService } from "../../src/refunds/refunds.service";
import { ReviewsService } from "../../src/reviews/reviews.service";
import { SellerApprovalService } from "../../src/seller/seller-approval.service";
import { WalletService } from "../../src/wallet/wallet.service";

describe("Refund and order cancellation lifecycle (MySQL integration)", () => {
  const prisma = new PrismaService();
  const payosService = {
    cancelPaymentLink: jest.fn().mockResolvedValue({ status: "CANCELLED" }),
    verifyWebhook: jest.fn(async (body: any) => body.verifiedData),
  };
  const mailService = {
    sendSellerSaleSuccessEmail: jest.fn().mockResolvedValue(undefined),
  };
  const notificationService = {};
  const userEmailDeliveryService = new UserEmailDeliveryService(
    prisma,
    { isEmailEnabled: jest.fn().mockResolvedValue(true) } as any,
  );
  const userNotificationService = new UserNotificationService(
    prisma,
    undefined,
    userEmailDeliveryService,
  );
  const couponsService = new CouponsService(prisma, userNotificationService);
  const walletService = new WalletService(
    prisma,
    mailService as any,
    notificationService as any,
    userNotificationService,
  );
  const refundsService = new RefundsService(
    prisma,
    walletService,
    userNotificationService,
  );
  const sellerApprovalService = new SellerApprovalService(prisma);
  const ordersService = new OrdersService(
    prisma,
    couponsService,
    sellerApprovalService,
  );
  const paymentsService = new PaymentsService(
    prisma,
    payosService as any,
    walletService,
    mailService as any,
    couponsService,
    refundsService,
    userNotificationService,
  );
  const downloadsService = new DownloadsService(prisma, {} as any);
  const reviewsService = new ReviewsService(prisma);
  let sequence = 0;

  beforeAll(async () => prisma.$connect());

  beforeEach(async () => {
    await resetDatabase();
    sequence = 0;
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  async function resetDatabase() {
    await prisma.userEmailDelivery.deleteMany();
    await prisma.userNotification.deleteMany();
    await prisma.userNotificationPreference.deleteMany();
    await prisma.download.deleteMany();
    await prisma.review.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.disputeComment.deleteMany();
    await prisma.dispute.deleteMany();
    await prisma.sellerTransaction.deleteMany();
    await prisma.payoutRequest.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.couponRedemption.deleteMany();
    await prisma.couponUserUsage.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.order.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.productFile.deleteMany();
    await prisma.productImage.deleteMany();
    await prisma.sellerWallet.deleteMany();
    await prisma.product.deleteMany();
    await prisma.sellerProfile.deleteMany();
    await prisma.category.deleteMany();
    await prisma.user.deleteMany();
    await prisma.role.deleteMany();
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
        email: `${roleName}-${sequence}@refund.integration.test`,
        username: `${roleName}-${sequence}-refund`,
        fullName: `${roleName} ${sequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function createBaseOrder(status: OrderStatus) {
    const buyer = await createUser(RoleName.user);
    const otherBuyer = await createUser(RoleName.user);
    const sellerUser = await createUser(RoleName.seller);
    const admin = await createUser(RoleName.admin);
    const suffix = ++sequence;
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: `Refund Shop ${suffix}`,
        slug: `refund-shop-${suffix}`,
        status: SellerStatus.approved,
      },
    });
    const category = await prisma.category.create({
      data: {
        name: `Refund Category ${suffix}`,
        slug: `refund-category-${suffix}`,
      },
    });
    const product = await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: `Refund Product ${suffix}`,
        slug: `refund-product-${suffix}`,
        description: "Refund integration fixture",
        price: 100_000,
        status: ProductStatus.approved,
        approvedAt: new Date(),
        publishedAt: new Date(),
      },
    });
    const order = await prisma.order.create({
      data: {
        userId: buyer.id,
        orderNumber: `REF-${suffix}`,
        status,
        subtotal: 100_000,
        total: 100_000,
        paidAt: status === OrderStatus.paid ? new Date() : null,
      },
    });
    const orderItem = await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId: product.id,
        sellerId: seller.id,
        productTitle: product.title,
        productSlug: product.slug,
        unitPrice: 100_000,
        totalPrice: 100_000,
      },
    });
    return {
      buyer,
      otherBuyer,
      sellerUser,
      admin,
      seller,
      category,
      product,
      order,
      orderItem,
    };
  }

  async function createPaidFixture(
    transactionStatus: SellerTransactionStatus,
    availableBalance?: number,
  ) {
    const base = await createBaseOrder(OrderStatus.paid);
    const payment = await prisma.payment.create({
      data: {
        orderId: base.order.id,
        userId: base.buyer.id,
        amount: 100_000,
        method: PaymentMethod.mock,
        provider: "mock",
        status: PaymentStatus.success,
        transactionId: `paid-${++sequence}`,
        paidAt: new Date(),
      },
    });
    const netAmount = 90_000;
    const wallet = await prisma.sellerWallet.create({
      data: {
        sellerId: base.seller.id,
        totalRevenue: netAmount,
        pendingBalance:
          transactionStatus === SellerTransactionStatus.pending ? netAmount : 0,
        heldBalance:
          transactionStatus === SellerTransactionStatus.held ? netAmount : 0,
        availableBalance:
          transactionStatus === SellerTransactionStatus.available
            ? (availableBalance ?? netAmount)
            : 0,
        withdrawnBalance:
          transactionStatus === SellerTransactionStatus.available &&
          availableBalance === 0
            ? netAmount
            : 0,
      },
    });
    const transaction = await prisma.sellerTransaction.create({
      data: {
        sellerId: base.seller.id,
        walletId: wallet.id,
        orderId: base.order.id,
        orderItemId: base.orderItem.id,
        productId: base.product.id,
        paymentId: payment.id,
        grossAmount: 100_000,
        platformFee: 10_000,
        platformFeeRate: 10,
        netAmount,
        type: SellerTransactionType.sale,
        status: transactionStatus,
        availableAt: new Date(Date.now() - 60_000),
        releasedAt:
          transactionStatus === SellerTransactionStatus.available
            ? new Date()
            : null,
      },
    });
    return { ...base, payment, wallet, transaction, netAmount };
  }

  async function createLatePaymentFixture(itemCount: number) {
    const buyer = await createUser(RoleName.user);
    const category = await prisma.category.create({
      data: {
        name: `Late Payment Category ${++sequence}`,
        slug: `late-payment-category-${sequence}`,
      },
    });
    const sellerCount = Math.min(3, itemCount);
    const sellers: Array<{ id: string }> = [];
    for (let index = 0; index < sellerCount; index += 1) {
      const sellerUser = await createUser(RoleName.seller);
      sellers.push(
        await prisma.sellerProfile.create({
          data: {
            userId: sellerUser.id,
            shopName: `Late Payment Shop ${sequence}-${index}`,
            slug: `late-payment-shop-${sequence}-${index}`,
            status: SellerStatus.approved,
          },
        }),
      );
    }
    const products = Array.from({ length: itemCount }, (_, index) => {
      const seller = sellers[index % sellers.length];
      const price = 50_000 + index * 1_000;
      return {
        id: randomUUID(),
        sellerId: seller.id,
        categoryId: category.id,
        title: `Late Payment Product ${sequence}-${index}`,
        slug: `late-payment-product-${sequence}-${index}`,
        description: "Late payment batch fixture",
        price,
        status: ProductStatus.approved,
        approvedAt: new Date(),
        publishedAt: new Date(),
      };
    });
    await prisma.product.createMany({ data: products });
    const total = products.reduce((sum, product) => sum + product.price, 0);
    const order = await prisma.order.create({
      data: {
        userId: buyer.id,
        orderNumber: `LATE-BATCH-${++sequence}`,
        status: OrderStatus.pending,
        subtotal: total,
        total,
      },
    });
    const orderItems = products.map((product) => ({
      id: randomUUID(),
      orderId: order.id,
      productId: product.id,
      sellerId: product.sellerId,
      productTitle: product.title,
      productSlug: product.slug,
      unitPrice: product.price,
      quantity: 1,
      totalPrice: product.price,
    }));
    await prisma.orderItem.createMany({ data: orderItems });
    const orderCode = String(8_600_000_000_000 + sequence + itemCount);
    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        userId: buyer.id,
        amount: total,
        method: PaymentMethod.payos,
        provider: "payos",
        status: PaymentStatus.pending,
        orderCode,
        providerTransactionId: `late-batch-link-${sequence}-${itemCount}`,
      },
    });
    return {
      buyer,
      sellers,
      products,
      order,
      orderItems,
      payment,
      orderCode,
      total,
    };
  }

  async function requestRefund(
    fixture: Awaited<ReturnType<typeof createPaidFixture>>,
    disputeId?: string,
  ) {
    return refundsService.request(fixture.buyer.id, {
      orderId: fixture.order.id,
      orderItemId: fixture.orderItem.id,
      reason: "Sản phẩm không đáp ứng mô tả đã công bố.",
      bankCode: "VCB",
      accountNumber: "00123456789",
      accountName: "NGUYỄN VĂN A",
      disputeId,
    });
  }

  async function expectWallet(
    walletId: string,
    expected: {
      total: number;
      pending: number;
      held: number;
      available: number;
      withdrawn?: number;
    },
  ) {
    const wallet = await prisma.sellerWallet.findUniqueOrThrow({
      where: { id: walletId },
    });
    expect(Number(wallet.totalRevenue)).toBe(expected.total);
    expect(Number(wallet.pendingBalance)).toBe(expected.pending);
    expect(Number(wallet.heldBalance)).toBe(expected.held);
    expect(Number(wallet.availableBalance)).toBe(expected.available);
    if (expected.withdrawn !== undefined) {
      expect(Number(wallet.withdrawnBalance)).toBe(expected.withdrawn);
    }
  }

  it("cancels an owned unpaid order, releases coupon reservation, and is idempotent", async () => {
    const fixture = await createBaseOrder(OrderStatus.pending);
    const coupon = await prisma.coupon.create({
      data: {
        productId: fixture.product.id,
        code: `CANCEL-${++sequence}`,
        type: CouponType.fixed,
        value: 10_000,
        usageLimit: 10,
        reservedCount: 1,
      },
    });
    await prisma.orderItem.update({
      where: { id: fixture.orderItem.id },
      data: {
        couponId: coupon.id,
        couponCode: coupon.code,
        couponType: coupon.type,
        couponValue: coupon.value,
        discountAmount: 10_000,
        totalPrice: 90_000,
      },
    });
    await prisma.order.update({
      where: { id: fixture.order.id },
      data: { discountTotal: 10_000, total: 90_000, couponId: coupon.id },
    });
    await prisma.couponUserUsage.create({
      data: {
        couponId: coupon.id,
        userId: fixture.buyer.id,
        reservedCount: 1,
      },
    });
    await prisma.couponRedemption.create({
      data: {
        couponId: coupon.id,
        userId: fixture.buyer.id,
        orderId: fixture.order.id,
        orderItemId: fixture.orderItem.id,
        status: CouponRedemptionStatus.reserved,
        discountAmount: 10_000,
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    const payment = await prisma.payment.create({
      data: {
        orderId: fixture.order.id,
        userId: fixture.buyer.id,
        amount: 90_000,
        method: PaymentMethod.payos,
        provider: "payos",
        status: PaymentStatus.pending,
        orderCode: String(9_000_000_000_000 + sequence),
        providerTransactionId: `cancel-link-${sequence}`,
      },
    });

    const first = await paymentsService.cancelOrder(
      fixture.buyer.id,
      fixture.order.id,
    );
    const second = await paymentsService.cancelOrder(
      fixture.buyer.id,
      fixture.order.id,
    );

    expect(first.status).toBe(OrderStatus.cancelled);
    expect(second.status).toBe(OrderStatus.cancelled);
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }))
        .status,
    ).toBe(PaymentStatus.cancelled);
    const redemption = await prisma.couponRedemption.findUniqueOrThrow({
      where: { orderItemId: fixture.orderItem.id },
    });
    expect(redemption.status).toBe(CouponRedemptionStatus.released);
    expect(
      Number(
        (await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } }))
          .reservedCount,
      ),
    ).toBe(0);
    expect(payosService.cancelPaymentLink).toHaveBeenCalledTimes(1);
    expect(
      await prisma.auditLog.count({
        where: { action: "order.cancelled", entityId: fixture.order.id },
      }),
    ).toBe(1);
  });

  it("rejects cancellation by another buyer and cancellation of a paid order", async () => {
    const pending = await createBaseOrder(OrderStatus.pending);
    await expect(
      paymentsService.cancelOrder(pending.otherBuyer.id, pending.order.id),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await resetDatabase();
    const paid = await createPaidFixture(SellerTransactionStatus.pending);
    await expect(
      paymentsService.cancelOrder(paid.buyer.id, paid.order.id),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("allows an Admin to cancel an unpaid order without bypassing paid-order rules", async () => {
    const pending = await createBaseOrder(OrderStatus.pending);
    const result = await paymentsService.cancelOrder(
      pending.admin.id,
      pending.order.id,
      RoleName.admin,
    );
    expect(result.status).toBe(OrderStatus.cancelled);

    await resetDatabase();
    const paid = await createPaidFixture(SellerTransactionStatus.pending);
    await expect(
      paymentsService.cancelOrder(paid.admin.id, paid.order.id, RoleName.admin),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("reconciles a verified late payOS payment into an approved refund with held seller funds", async () => {
    const fixture = await createBaseOrder(OrderStatus.pending);
    const orderCode = String(8_500_000_000_000 + sequence);
    const payment = await prisma.payment.create({
      data: {
        orderId: fixture.order.id,
        userId: fixture.buyer.id,
        amount: 100_000,
        method: PaymentMethod.payos,
        provider: "payos",
        status: PaymentStatus.pending,
        orderCode,
        providerTransactionId: `late-link-${sequence}`,
      },
    });
    await paymentsService.cancelOrder(fixture.buyer.id, fixture.order.id);

    await paymentsService.handlePayosWebhook({
      data: { present: true },
      verifiedData: {
        orderCode: Number(orderCode),
        amount: 100_000,
        code: "00",
        desc: "success",
        reference: `late-ref-${sequence}`,
        paymentLinkId: `late-link-${sequence}`,
      },
    });

    const refund = await prisma.refund.findUniqueOrThrow({
      where: { orderItemId: fixture.orderItem.id },
    });
    const transaction = await prisma.sellerTransaction.findUniqueOrThrow({
      where: {
        orderItemId_sellerId_type: {
          orderItemId: fixture.orderItem.id,
          sellerId: fixture.seller.id,
          type: SellerTransactionType.sale,
        },
      },
    });
    expect(refund.status).toBe(RefundStatus.APPROVED);
    expect(refund.source).toBe(RefundSource.LATE_PAYMENT);
    expect(refund.sourceTransactionId).toBe(transaction.id);
    expect(transaction.status).toBe(SellerTransactionStatus.held);
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }))
        .status,
    ).toBe(PaymentStatus.success);
    expect(
      (
        await prisma.order.findUniqueOrThrow({
          where: { id: fixture.order.id },
        })
      ).status,
    ).toBe(OrderStatus.paid);
    const wallet = await prisma.sellerWallet.findUniqueOrThrow({
      where: { sellerId: fixture.seller.id },
    });
    await expectWallet(wallet.id, {
      total: 90_000,
      pending: 0,
      held: 90_000,
      available: 0,
    });
  });

  it.each([1, 10, 25, 50])(
    "settles a cancelled %i-item late payment with exact, idempotent refund and wallet effects",
    async (itemCount) => {
      const previousRate = process.env.PLATFORM_COMMISSION_RATE;
      process.env.PLATFORM_COMMISSION_RATE = "10";
      try {
        const fixture = await createLatePaymentFixture(itemCount);
        await paymentsService.cancelOrder(fixture.buyer.id, fixture.order.id);
        const webhook = {
          data: { present: true },
          verifiedData: {
            orderCode: Number(fixture.orderCode),
            amount: fixture.total,
            code: "00",
            desc: "success",
            reference: `late-batch-ref-${sequence}-${itemCount}`,
            paymentLinkId: `late-batch-link-${sequence}-${itemCount}`,
          },
        };

        await paymentsService.handlePayosWebhook(webhook);
        await paymentsService.handlePayosWebhook(webhook);

        const [refunds, transactions, wallets, audits] = await Promise.all([
          prisma.refund.findMany({
            where: { orderId: fixture.order.id },
            orderBy: { orderItemId: "asc" },
          }),
          prisma.sellerTransaction.findMany({
            where: {
              orderId: fixture.order.id,
              type: SellerTransactionType.sale,
            },
            orderBy: { orderItemId: "asc" },
          }),
          prisma.sellerWallet.findMany({
            where: {
              sellerId: { in: fixture.sellers.map((seller) => seller.id) },
            },
          }),
          prisma.auditLog.count({
            where: {
              action: "refund.late_payment_required",
              entityType: "refund",
            },
          }),
        ]);
        expect(refunds).toHaveLength(itemCount);
        expect(transactions).toHaveLength(itemCount);
        expect(audits).toBe(itemCount);

        const transactionByItem = new Map(
          transactions.map((transaction) => [
            transaction.orderItemId,
            transaction,
          ]),
        );
        for (const refund of refunds) {
          const transaction = transactionByItem.get(refund.orderItemId);
          expect(transaction).toBeDefined();
          expect(refund.source).toBe(RefundSource.LATE_PAYMENT);
          expect(refund.sourceTransactionId).toBe(transaction!.id);
          expect(Number(refund.sellerAmount)).toBe(
            Number(transaction!.netAmount),
          );
          expect(Number(refund.platformFee)).toBe(
            Number(transaction!.platformFee),
          );
          expect(transaction!.status).toBe(SellerTransactionStatus.held);
        }

        for (const seller of fixture.sellers) {
          const sellerItems = fixture.products.filter(
            (product) => product.sellerId === seller.id,
          );
          const expectedGross = sellerItems.reduce(
            (sum, product) => sum + product.price,
            0,
          );
          const expectedNet = sellerItems.reduce(
            (sum, product) =>
              sum + product.price - Math.round(product.price * 0.1),
            0,
          );
          const wallet = wallets.find((entry) => entry.sellerId === seller.id);
          expect(wallet).toBeDefined();
          expect(Number(wallet!.totalRevenue)).toBe(expectedNet);
          expect(Number(wallet!.heldBalance)).toBe(expectedNet);
          expect(Number(wallet!.pendingBalance)).toBe(0);
          const sellerLedger = transactions.filter(
            (transaction) => transaction.sellerId === seller.id,
          );
          expect(
            sellerLedger.reduce(
              (sum, transaction) => sum + Number(transaction.grossAmount),
              0,
            ),
          ).toBe(expectedGross);
          expect(
            sellerLedger.reduce(
              (sum, transaction) => sum + Number(transaction.netAmount),
              0,
            ),
          ).toBe(expectedNet);
        }
      } finally {
        if (previousRate === undefined) {
          delete process.env.PLATFORM_COMMISSION_RATE;
        } else {
          process.env.PLATFORM_COMMISSION_RATE = previousRate;
        }
      }
    },
    30_000,
  );

  it("commits late-payment financial mutations despite post-commit notification failure and retries safely", async () => {
    const fixture = await createLatePaymentFixture(3);
    await paymentsService.cancelOrder(fixture.buyer.id, fixture.order.id);
    const [notificationBaseline, emailBaseline] = await Promise.all([
      prisma.userNotification.count(),
      prisma.userEmailDelivery.count(),
    ]);
    const webhook = {
      data: { present: true },
      verifiedData: {
        orderCode: Number(fixture.orderCode),
        amount: fixture.total,
        code: "00",
        desc: "success",
        reference: `late-rollback-ref-${sequence}`,
        paymentLinkId: `late-batch-link-${sequence}-3`,
      },
    };
    const originalNotify = userNotificationService.notifyOrderPaid.bind(
      userNotificationService,
    );
    const notifySpy = jest
      .spyOn(userNotificationService, "notifyOrderPaid")
      .mockImplementationOnce(
        async (...args: Parameters<typeof originalNotify>) => {
          await originalNotify(...args);
          throw new Error("controlled post-notification failure");
        },
      );

    await expect(paymentsService.handlePayosWebhook(webhook)).resolves.toEqual({
      success: true,
    });
    const [
      failedOrder,
      failedPayment,
      refundCount,
      ledgerCount,
      wallets,
      notificationCount,
      emailCount,
    ] = await Promise.all([
      prisma.order.findUniqueOrThrow({ where: { id: fixture.order.id } }),
      prisma.payment.findUniqueOrThrow({ where: { id: fixture.payment.id } }),
      prisma.refund.count({ where: { orderId: fixture.order.id } }),
      prisma.sellerTransaction.count({
        where: { orderId: fixture.order.id },
      }),
      prisma.sellerWallet.findMany({
        where: {
          sellerId: { in: fixture.sellers.map((seller) => seller.id) },
        },
      }),
      prisma.userNotification.count(),
      prisma.userEmailDelivery.count(),
    ]);
    expect(failedOrder.status).toBe(OrderStatus.paid);
    expect(failedPayment.status).toBe(PaymentStatus.success);
    expect(refundCount).toBe(3);
    expect(ledgerCount).toBe(3);
    expect(wallets).toHaveLength(3);
    expect(notificationCount).toBe(notificationBaseline + 4);
    expect(emailCount).toBe(emailBaseline + 4);

    notifySpy.mockRestore();
    await paymentsService.handlePayosWebhook(webhook);
    expect(
      await prisma.refund.count({ where: { orderId: fixture.order.id } }),
    ).toBe(3);
    expect(
      await prisma.sellerTransaction.count({
        where: { orderId: fixture.order.id },
      }),
    ).toBe(3);
    expect(
      await prisma.order.findUniqueOrThrow({ where: { id: fixture.order.id } }),
    ).toMatchObject({ status: OrderStatus.paid });
    expect(await prisma.userNotification.count()).toBe(
      notificationBaseline + 4,
    );
    expect(await prisma.userEmailDelivery.count()).toBe(emailBaseline + 4);
  });

  it("serializes cancellation against payment completion without losing a paid webhook", async () => {
    const fixture = await createBaseOrder(OrderStatus.pending);
    const orderCode = String(8_600_000_000_000 + sequence);
    const payment = await prisma.payment.create({
      data: {
        orderId: fixture.order.id,
        userId: fixture.buyer.id,
        amount: 100_000,
        method: PaymentMethod.payos,
        provider: "payos",
        status: PaymentStatus.pending,
        orderCode,
        providerTransactionId: `race-link-${sequence}`,
      },
    });
    const webhook = {
      data: { present: true },
      verifiedData: {
        orderCode: Number(orderCode),
        amount: 100_000,
        code: "00",
        desc: "success",
        reference: `race-ref-${sequence}`,
        paymentLinkId: `race-link-${sequence}`,
      },
    };

    const [cancelResult, webhookResult] = await Promise.allSettled([
      paymentsService.cancelOrder(fixture.buyer.id, fixture.order.id),
      paymentsService.handlePayosWebhook(webhook),
    ]);

    expect(webhookResult.status).toBe("fulfilled");
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }))
        .status,
    ).toBe(PaymentStatus.success);
    expect(
      (
        await prisma.order.findUniqueOrThrow({
          where: { id: fixture.order.id },
        })
      ).status,
    ).toBe(OrderStatus.paid);
    const refund = await prisma.refund.findUnique({
      where: { orderItemId: fixture.orderItem.id },
    });
    if (cancelResult.status === "fulfilled") {
      expect(refund?.status).toBe(RefundStatus.APPROVED);
      expect(refund?.source).toBe(RefundSource.LATE_PAYMENT);
    } else {
      expect(cancelResult.reason).toBeInstanceOf(BadRequestException);
      expect(refund).toBeNull();
    }
    expect(
      await prisma.sellerTransaction.count({
        where: {
          orderItemId: fixture.orderItem.id,
          type: SellerTransactionType.sale,
        },
      }),
    ).toBe(1);
  });

  it.each([
    SellerTransactionStatus.pending,
    SellerTransactionStatus.held,
    SellerTransactionStatus.available,
  ])(
    "holds and reverses %s seller funds exactly once using original commission snapshot",
    async (transactionStatus) => {
      const fixture = await createPaidFixture(transactionStatus);
      const requested = await requestRefund(fixture);
      expect(requested.status).toBe(RefundStatus.REQUESTED);
      expect(requested.amount).toBe(100_000);
      expect(requested.sellerAmount).toBe(90_000);
      expect(requested.platformFee).toBe(10_000);
      await expectWallet(fixture.wallet.id, {
        total: 90_000,
        pending: 0,
        held: 90_000,
        available: 0,
      });

      await refundsService.approve(fixture.admin.id, requested.id, {});
      const completed = await refundsService.completeManual(
        fixture.admin.id,
        requested.id,
        { manualRefundReference: `manual-${transactionStatus}-${sequence}` },
      );
      const retry = await refundsService.completeManual(
        fixture.admin.id,
        requested.id,
        { manualRefundReference: `ignored-retry-${sequence}` },
      );

      expect(completed.status).toBe(RefundStatus.COMPLETED);
      expect(retry.id).toBe(completed.id);
      expect(retry.manualRefundReference).toBe(completed.manualRefundReference);
      await expectWallet(fixture.wallet.id, {
        total: 0,
        pending: 0,
        held: 0,
        available: 0,
      });
      expect(
        await prisma.sellerTransaction.count({
          where: {
            orderItemId: fixture.orderItem.id,
            type: SellerTransactionType.refund,
          },
        }),
      ).toBe(1);
      expect(
        (
          await prisma.sellerTransaction.findUniqueOrThrow({
            where: { id: fixture.transaction.id },
          })
        ).status,
      ).toBe(SellerTransactionStatus.refunded);
    },
  );

  it("rejects concurrent and sequential duplicate refund requests without holding wallet twice", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const concurrent = await Promise.allSettled([
      requestRefund(fixture),
      requestRefund(fixture),
    ]);
    const fulfilled = concurrent.filter(
      (
        result,
      ): result is PromiseFulfilledResult<
        Awaited<ReturnType<typeof requestRefund>>
      > => result.status === "fulfilled",
    );
    const rejected = concurrent.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);
    expect(rejected[0].reason).toMatchObject({
      status: 409,
      response: { code: "REFUND_ALREADY_EXISTS" },
    });
    await expect(requestRefund(fixture)).rejects.toMatchObject({
      status: 409,
      response: { code: "REFUND_ALREADY_EXISTS" },
    });
    expect(await prisma.refund.count()).toBe(1);
    await expectWallet(fixture.wallet.id, {
      total: 90_000,
      pending: 0,
      held: 90_000,
      available: 0,
    });
  });

  it("commits before slow rich-response hydration exceeds the old transaction timeout", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const refundLogger = (
      refundsService as unknown as {
        logger: { log: (message: string) => void };
      }
    ).logger;
    const timingSpy = jest
      .spyOn(refundLogger, "log")
      .mockImplementation(() => undefined);
    const hydrate = prisma.refund.findUniqueOrThrow.bind(prisma.refund);
    const hydrationSpy = jest
      .spyOn(prisma.refund, "findUniqueOrThrow")
      .mockImplementationOnce((args) => {
        const delayed = hydrate(args).then(async (persisted) => {
          await new Promise((resolve) => setTimeout(resolve, 5_100));
          return persisted;
        });
        return delayed as unknown as ReturnType<
          typeof prisma.refund.findUniqueOrThrow
        >;
      });

    const startedAt = Date.now();
    const requested = await requestRefund(fixture);

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(5_000);
    expect(requested.order.id).toBe(fixture.order.id);
    expect(requested.orderItem.id).toBe(fixture.orderItem.id);
    expect(requested.payment.id).toBe(fixture.payment.id);
    expect(await prisma.refund.count()).toBe(1);
    const timing = JSON.parse(timingSpy.mock.calls[0][0]) as {
      transactionDurationMs: number;
      responseQueryDurationMs: number;
    };
    expect(timing.transactionDurationMs).toBeLessThan(5_000);
    expect(timing.responseQueryDurationMs).toBeGreaterThanOrEqual(5_000);
    hydrationSpy.mockRestore();
    timingSpy.mockRestore();
  });

  it("rolls back refund, wallet, and seller transaction when an in-transaction DB write fails", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const hold = walletService.holdSaleTransactionForRefund.bind(walletService);
    const holdSpy = jest
      .spyOn(walletService, "holdSaleTransactionForRefund")
      .mockImplementationOnce(async (tx, orderItemId, options) => {
        const result = await hold(tx, orderItemId, options);
        await tx.auditLog.create({
          data: {
            actorId: "missing-refund-test-actor",
            action: "refund.test_forced_failure",
            entityType: "refund",
            entityId: fixture.orderItem.id,
          },
        });
        return result;
      });

    await expect(requestRefund(fixture)).rejects.toMatchObject({
      code: "P2003",
    });
    holdSpy.mockRestore();
    expect(await prisma.refund.count()).toBe(0);
    expect(
      (
        await prisma.sellerTransaction.findUniqueOrThrow({
          where: { id: fixture.transaction.id },
        })
      ).status,
    ).toBe(SellerTransactionStatus.pending);
    await expectWallet(fixture.wallet.id, {
      total: 90_000,
      pending: 90_000,
      held: 0,
      available: 0,
    });
  });

  it("snapshots a normalized manual destination and preserves a leading-zero account number", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const requested = await refundsService.request(fixture.buyer.id, {
      orderId: fixture.order.id,
      orderItemId: fixture.orderItem.id,
      reason: "Sản phẩm không đáp ứng mô tả đã công bố.",
      bankCode: "970436",
      accountNumber: "00123456789",
      accountName: "  NGUYỄN   VĂN A  ",
    });

    expect(requested.refundMethod).toBe(RefundMethod.MANUAL_BANK_TRANSFER);
    expect(requested.refundBankCode).toBe("VCB");
    expect(requested.refundBankName).toBe("Vietcombank");
    expect(requested.refundAccountNumber).toBe("00123456789");
    expect(requested.refundAccountName).toBe("NGUYỄN VĂN A");
    expect(
      (await refundsService.getAdmin(requested.id)).refundAccountNumber,
    ).toBe("00123456789");
  });

  it("enforces destination ownership and locks an existing destination after approval", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const requested = await requestRefund(fixture);

    await expect(
      refundsService.getMine(fixture.otherBuyer.id, requested.id),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      refundsService.updateDestination(fixture.otherBuyer.id, requested.id, {
        bankCode: "TCB",
        accountNumber: "0099999999",
        accountName: "NGƯỜI DÙNG KHÁC",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const updated = await refundsService.updateDestination(
      fixture.buyer.id,
      requested.id,
      {
        bankCode: "TCB",
        accountNumber: "0000004321",
        accountName: "TRẦN THỊ B",
      },
    );
    expect(updated.refundBankName).toBe("Techcombank");
    expect(updated.refundAccountNumber).toBe("0000004321");

    await refundsService.approve(fixture.admin.id, requested.id, {});
    await expect(
      refundsService.updateDestination(fixture.buyer.id, requested.id, {
        bankCode: "VCB",
        accountNumber: "0011111111",
        accountName: "TRẦN THỊ B",
      }),
    ).rejects.toMatchObject({
      response: { code: "REFUND_DESTINATION_IMMUTABLE" },
    });

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: "refund.destination_updated", entityId: requested.id },
    });
    expect(JSON.stringify(audit.metadata)).not.toContain("0000004321");
    expect(JSON.stringify(audit.metadata)).toContain("******4321");
  });

  it("blocks approval and completion for legacy pending refunds without a destination", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const requested = await requestRefund(fixture);
    await prisma.refund.update({
      where: { id: requested.id },
      data: {
        refundMethod: null,
        refundBankCode: null,
        refundBankName: null,
        refundAccountNumber: null,
        refundAccountName: null,
      },
    });

    await expect(
      refundsService.approve(fixture.admin.id, requested.id, {}),
    ).rejects.toMatchObject({
      response: { code: "REFUND_DESTINATION_REQUIRED" },
    });

    await prisma.refund.update({
      where: { id: requested.id },
      data: { status: RefundStatus.APPROVED },
    });
    await expect(
      refundsService.completeManual(fixture.admin.id, requested.id, {
        manualRefundReference: "FT-LEGACY-MISSING",
      }),
    ).rejects.toMatchObject({
      response: { code: "REFUND_DESTINATION_REQUIRED" },
    });

    const backfilled = await refundsService.updateDestination(
      fixture.buyer.id,
      requested.id,
      {
        bankCode: "VCB",
        accountNumber: "00123456789",
        accountName: "NGUYỄN VĂN A",
      },
    );
    expect(backfilled.refundMethod).toBe(RefundMethod.MANUAL_BANK_TRANSFER);
  });

  it("requires a real reference, completes concurrently once, and keeps legacy history readable", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const requested = await requestRefund(fixture);
    await refundsService.approve(fixture.admin.id, requested.id, {});

    await expect(
      refundsService.completeManual(fixture.admin.id, requested.id, {
        manualRefundReference: "   ",
      }),
    ).rejects.toMatchObject({
      response: { code: "REFUND_REFERENCE_REQUIRED" },
    });

    const reference = `FT-CONCURRENT-${sequence}`;
    const [first, second] = await Promise.all([
      refundsService.completeManual(fixture.admin.id, requested.id, {
        manualRefundReference: reference,
      }),
      refundsService.completeManual(fixture.admin.id, requested.id, {
        manualRefundReference: reference,
      }),
    ]);
    expect(first.status).toBe(RefundStatus.COMPLETED);
    expect(second.status).toBe(RefundStatus.COMPLETED);
    expect(first.manualRefundReference).toBe(reference);
    expect(first.completedAt).toBeTruthy();
    expect(
      await prisma.sellerTransaction.count({
        where: {
          orderItemId: fixture.orderItem.id,
          type: SellerTransactionType.refund,
        },
      }),
    ).toBe(1);

    await prisma.refund.update({
      where: { id: requested.id },
      data: {
        refundMethod: null,
        refundBankCode: null,
        refundBankName: null,
        refundAccountNumber: null,
        refundAccountName: null,
      },
    });
    const legacy = await refundsService.getMine(fixture.buyer.id, requested.id);
    expect(legacy.status).toBe(RefundStatus.COMPLETED);
    expect(legacy.manualRefundReference).toBe(reference);
  });

  it("does not expose buyer refund destination through seller order responses", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const requested = await requestRefund(fixture);
    const sellerOrder = await ordersService.findOne(
      fixture.sellerUser.id,
      RoleName.seller,
      fixture.order.id,
    );
    const sellerRefund = sellerOrder.items[0].refund as Record<string, unknown>;

    expect(sellerRefund.id).toBe(requested.id);
    expect(sellerRefund).not.toHaveProperty("refundBankCode");
    expect(sellerRefund).not.toHaveProperty("refundBankName");
    expect(sellerRefund).not.toHaveProperty("refundAccountNumber");
    expect(sellerRefund).not.toHaveProperty("refundAccountName");
    expect(sellerRefund).not.toHaveProperty("manualRefundReference");
  });

  it("does not create a negative wallet when seller funds were paid out and records a retryable failure", async () => {
    const fixture = await createPaidFixture(
      SellerTransactionStatus.available,
      0,
    );
    const requested = await requestRefund(fixture);
    const payout = await prisma.payoutRequest.create({
      data: {
        sellerId: fixture.seller.id,
        walletId: fixture.wallet.id,
        amount: fixture.netAmount,
        status: PayoutRequestStatus.paid,
        bankName: "Integration Bank",
        bankAccountNumber: "0000000001",
        bankAccountName: "REFUND SELLER",
        paidAt: new Date(),
        payoutProvider: "manual",
        payoutReference: `paid-out-${sequence}`,
      },
    });
    expect(requested.walletStatus).toBe(RefundWalletStatus.MANUAL_REQUIRED);
    await refundsService.approve(fixture.admin.id, requested.id, {});

    await expect(
      refundsService.completeManual(fixture.admin.id, requested.id, {
        manualRefundReference: `manual-failed-${sequence}`,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const failed = await prisma.refund.findUniqueOrThrow({
      where: { id: requested.id },
    });
    expect(failed.status).toBe(RefundStatus.FAILED);
    expect(failed.completedAt).toBeNull();
    expect(failed.manualRefundReference).toBeNull();
    await expectWallet(fixture.wallet.id, {
      total: 90_000,
      pending: 0,
      held: 0,
      available: 0,
      withdrawn: 90_000,
    });
    expect(
      (
        await prisma.payoutRequest.findUniqueOrThrow({
          where: { id: payout.id },
        })
      ).status,
    ).toBe(PayoutRequestStatus.paid);
  });

  it("restores held seller funds when Admin rejects a refund", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    const requested = await requestRefund(fixture);
    const rejected = await refundsService.reject(
      fixture.admin.id,
      requested.id,
      { adminNote: "Yêu cầu không đáp ứng chính sách hoàn tiền." },
    );

    expect(rejected.status).toBe(RefundStatus.REJECTED);
    expect(rejected.walletStatus).toBe(RefundWalletStatus.RELEASED);
    expect(
      (
        await prisma.sellerTransaction.findUniqueOrThrow({
          where: { id: fixture.transaction.id },
        })
      ).status,
    ).toBe(SellerTransactionStatus.pending);
    await expectWallet(fixture.wallet.id, {
      total: 90_000,
      pending: 90_000,
      held: 0,
      available: 0,
    });
  });

  it("keeps dispute open on failure and resolves it only after a successful retry", async () => {
    const fixture = await createPaidFixture(
      SellerTransactionStatus.available,
      0,
    );
    const dispute = await prisma.dispute.create({
      data: {
        orderId: fixture.order.id,
        orderItemId: fixture.orderItem.id,
        productId: fixture.product.id,
        buyerId: fixture.buyer.id,
        sellerId: fixture.seller.id,
        reason: DisputeReason.other,
        description: "Refund dispute integration fixture",
        status: DisputeStatus.open,
      },
    });
    const requested = await requestRefund(fixture, dispute.id);
    await refundsService.approve(fixture.admin.id, requested.id, {});
    await expect(
      refundsService.completeManual(fixture.admin.id, requested.id, {
        manualRefundReference: `failed-dispute-${sequence}`,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(
      (await prisma.dispute.findUniqueOrThrow({ where: { id: dispute.id } }))
        .status,
    ).toBe(DisputeStatus.open);

    await prisma.sellerWallet.update({
      where: { id: fixture.wallet.id },
      data: { availableBalance: fixture.netAmount },
    });
    const completed = await refundsService.completeManual(
      fixture.admin.id,
      requested.id,
      { manualRefundReference: `recovered-dispute-${sequence}` },
    );
    expect(completed.status).toBe(RefundStatus.COMPLETED);
    expect(
      (await prisma.dispute.findUniqueOrThrow({ where: { id: dispute.id } }))
        .status,
    ).toBe(DisputeStatus.resolved);
  });

  it("revokes new download entitlement only after refund completion", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    expect(
      await downloadsService.findPurchasedProducts(fixture.buyer.id),
    ).toHaveLength(1);
    await reviewsService.create(fixture.buyer.id, fixture.product.id, {
      rating: 4,
      content: "Đánh giá được tạo trước khi hoàn tiền.",
    });
    await prisma.product.update({
      where: { id: fixture.product.id },
      data: { salesCount: 1 },
    });

    const requested = await requestRefund(fixture);
    expect(
      await downloadsService.findPurchasedProducts(fixture.buyer.id),
    ).toHaveLength(1);
    await refundsService.approve(fixture.admin.id, requested.id, {});
    await refundsService.completeManual(fixture.admin.id, requested.id, {
      manualRefundReference: `download-refund-${sequence}`,
    });

    expect(
      await downloadsService.findPurchasedProducts(fixture.buyer.id),
    ).toHaveLength(0);
    const eligibility = await reviewsService.eligibility(
      fixture.buyer.id,
      fixture.product.id,
    );
    expect(eligibility.canReview).toBe(false);
    expect(eligibility.hasReviewed).toBe(true);
    expect(await prisma.review.count()).toBe(1);
    expect(
      (
        await prisma.product.findUniqueOrThrow({
          where: { id: fixture.product.id },
        })
      ).salesCount,
    ).toBe(1);
  });

  it("enforces buyer ownership and Admin role metadata", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    await expect(
      refundsService.request(fixture.otherBuyer.id, {
        orderId: fixture.order.id,
        orderItemId: fixture.orderItem.id,
        reason: "Attempt to refund another buyer purchase.",
        bankCode: "VCB",
        accountNumber: "00123456789",
        accountName: "NGUYỄN VĂN A",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const guard = new RolesGuard(new Reflector());
    const contextFor = (role?: RoleName) =>
      ({
        getHandler: () => AdminRefundsController.prototype.approve,
        getClass: () => AdminRefundsController,
        switchToHttp: () => ({
          getRequest: () => ({ user: role ? { role } : undefined }),
        }),
      }) as unknown as ExecutionContext;

    expect(guard.canActivate(contextFor(RoleName.user))).toBe(false);
    expect(guard.canActivate(contextFor(RoleName.seller))).toBe(false);
    expect(guard.canActivate(contextFor())).toBe(false);
    expect(guard.canActivate(contextFor(RoleName.admin))).toBe(true);
  });

  it("blocks automatic release while an active refund exists", async () => {
    const fixture = await createPaidFixture(SellerTransactionStatus.pending);
    await prisma.refund.create({
      data: {
        idempotencyKey: `active-release-${sequence}`,
        orderId: fixture.order.id,
        orderItemId: fixture.orderItem.id,
        paymentId: fixture.payment.id,
        buyerId: fixture.buyer.id,
        sellerId: fixture.seller.id,
        sourceTransactionId: fixture.transaction.id,
        amount: 100_000,
        sellerAmount: 90_000,
        platformFee: 10_000,
        reason: "Active refund blocks automatic release.",
        status: RefundStatus.REQUESTED,
        walletStatus: RefundWalletStatus.HELD,
      },
    });

    const result = await walletService.autoReleaseTransaction(
      fixture.transaction.id,
      new Date(),
    );
    expect(result.outcome).toBe("blocked_by_refund");
    expect(
      (
        await prisma.sellerTransaction.findUniqueOrThrow({
          where: { id: fixture.transaction.id },
        })
      ).status,
    ).toBe(SellerTransactionStatus.held);
    await expectWallet(fixture.wallet.id, {
      total: 90_000,
      pending: 0,
      held: 90_000,
      available: 0,
    });
  });
});
