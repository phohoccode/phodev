import type { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import {
  ConversationReportStatus,
  DisputeReason,
  DisputeStatus,
  OrderStatus,
  PayoutRequestStatus,
  ProductReportReason,
  ProductReportStatus,
  ProductStatus,
  RefundStatus,
  RefundWalletStatus,
  RoleName,
  SellerStatus,
} from "@prisma/client";
import { AdminController } from "../../src/admin/admin.controller";
import { AdminService } from "../../src/admin/admin.service";
import { MailService } from "../../src/auth/mail.service";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { CouponsService } from "../../src/coupons/coupons.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SellerService } from "../../src/seller/seller.service";
import { SellerController } from "../../src/seller/seller.controller";
import { SellerApprovalGuard } from "../../src/seller/seller-approval.guard";
import { SellerApprovalService } from "../../src/seller/seller-approval.service";
import { StorageService } from "../../src/storage/storage.service";
import { ConfigService } from "@nestjs/config";

describe("Admin action counts (MySQL integration)", () => {
  const jwtSecret = "admin-action-counts-integration-secret";
  const prisma = new PrismaService();
  let app: INestApplication;
  let jwtService: JwtService;
  let sellerService: SellerService;
  let baseUrl: string;
  let adminId: string;
  let sellerUserId: string;
  let buyerId: string;
  let actionableDisputeId: string;
  let pendingPayoutId: string;
  let pendingProductId: string;
  let actionableProductReportId: string;
  let actionableChatReportId: string;
  let sequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [AdminController, SellerController],
      providers: [
        AdminService,
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === "JWT_ACCESS_SECRET") return jwtSecret;
              if (key === "ADMIN_ACTION_COUNTS_CACHE_TTL_MS") return "0";
              return undefined;
            },
          },
        },
        { provide: MailService, useValue: {} },
        { provide: CouponsService, useValue: {} },
        SellerApprovalService,
        SellerApprovalGuard,
        SellerService,
        { provide: StorageService, useValue: {} },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    await app.listen(0);
    baseUrl = await app.getUrl();
    jwtService = moduleRef.get(JwtService);
    sellerService = moduleRef.get(SellerService);
  });

  beforeEach(async () => {
    await resetDatabase();
    sequence = 0;
    await seedQueues();
  });

  afterAll(async () => {
    await resetDatabase();
    await app.close();
  });

  async function resetDatabase() {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.announcement.deleteMany();
    await prisma.conversationReport.deleteMany();
    await prisma.message.deleteMany();
    await prisma.quickReply.deleteMany();
    await prisma.conversation.deleteMany();
    await prisma.disputeComment.deleteMany();
    await prisma.dispute.deleteMany();
    await prisma.sellerTransaction.deleteMany();
    await prisma.payoutRequest.deleteMany();
    await prisma.sellerPayoutMethod.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.couponRedemption.deleteMany();
    await prisma.couponUserUsage.deleteMany();
    await prisma.download.deleteMany();
    await prisma.review.deleteMany();
    await prisma.productReport.deleteMany();
    await prisma.productReportIncident.deleteMany();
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
    await prisma.refreshToken.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.emailVerificationToken.deleteMany();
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
        email: `${roleName}-${sequence}@action-counts.test`,
        username: `${roleName}-${sequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function seedQueues() {
    const admin = await createUser(RoleName.admin);
    const sellerUser = await createUser(RoleName.seller);
    const pendingSellerUser = await createUser(RoleName.seller);
    const buyer = await createUser(RoleName.user);
    adminId = admin.id;
    sellerUserId = sellerUser.id;
    buyerId = buyer.id;

    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: "Action Queue Shop",
        slug: "action-queue-shop",
        status: SellerStatus.approved,
      },
    });
    await prisma.sellerProfile.create({
      data: {
        userId: pendingSellerUser.id,
        shopName: "Pending Action Queue Shop",
        slug: "pending-action-queue-shop",
        status: SellerStatus.pending,
      },
    });
    const category = await prisma.category.create({
      data: { name: "Action Queue", slug: "action-queue" },
    });
    const pendingSeller = await prisma.sellerProfile.findUniqueOrThrow({
      where: { userId: pendingSellerUser.id },
    });
    await prisma.product.create({
      data: {
        sellerId: pendingSeller.id,
        categoryId: category.id,
        title: "Pending Seller Rejected Product",
        slug: "pending-seller-rejected-product",
        description: "Must not leak into another seller count",
        price: 100_000,
        status: ProductStatus.rejected,
      },
    });
    const baseProduct = await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: "Action Queue Base Product",
        slug: "action-queue-base-product",
        description: "Integration fixture",
        price: 100_000,
        status: ProductStatus.approved,
      },
    });

    for (let index = 0; index < 5; index += 1) {
      const pendingProduct = await prisma.product.create({
        data: {
          sellerId: seller.id,
          categoryId: category.id,
          title: `Pending Product ${index}`,
          slug: `pending-product-${index}`,
          description: "Pending moderation fixture",
          price: 100_000,
          status: ProductStatus.pending,
        },
      });
      if (index === 0) pendingProductId = pendingProduct.id;
    }
    await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: "Soft-deleted Pending Product",
        slug: "soft-deleted-pending-product",
        description: "Must not be counted",
        price: 100_000,
        status: ProductStatus.pending,
        deletedAt: new Date(),
      },
    });
    await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: "Draft Product",
        slug: "draft-product",
        description: "Must not be counted",
        price: 100_000,
        status: ProductStatus.draft,
      },
    });

    const order = await prisma.order.create({
      data: {
        userId: buyer.id,
        orderNumber: "ACTION-QUEUE-ORDER",
        status: OrderStatus.paid,
        subtotal: 100_000,
        total: 100_000,
        paidAt: new Date(),
      },
    });
    const orderItem = await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId: baseProduct.id,
        sellerId: seller.id,
        productTitle: baseProduct.title,
        productSlug: baseProduct.slug,
        unitPrice: 100_000,
        totalPrice: 100_000,
      },
    });
    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        userId: buyer.id,
        amount: 100_000,
        method: "mock",
        status: "success",
        paidAt: new Date(),
      },
    });
    const extraOrderItems: Array<{ id: string }> = [];
    for (let index = 0; index < 6; index += 1) {
      extraOrderItems.push(
        await prisma.orderItem.create({
          data: {
            orderId: order.id,
            productId: baseProduct.id,
            sellerId: seller.id,
            productTitle: baseProduct.title,
            productSlug: baseProduct.slug,
            unitPrice: 100_000,
            totalPrice: 100_000,
          },
        }),
      );
    }

    const refundStatuses = [
      RefundStatus.REQUESTED,
      RefundStatus.APPROVED,
      RefundStatus.FAILED,
      RefundStatus.COMPLETED,
      RefundStatus.REJECTED,
    ];
    for (const [index, status] of refundStatuses.entries()) {
      await prisma.refund.create({
        data: {
          idempotencyKey: `action-count-refund-${index}`,
          orderId: order.id,
          orderItemId: extraOrderItems[index].id,
          paymentId: payment.id,
          buyerId: buyer.id,
          sellerId: seller.id,
          amount: 100_000,
          reason: `Refund ${index}`,
          status,
          walletStatus: RefundWalletStatus.MANUAL_REQUIRED,
        },
      });
    }

    const disputeStatuses = [
      DisputeStatus.open,
      DisputeStatus.open,
      DisputeStatus.in_review,
      DisputeStatus.resolved,
      DisputeStatus.resolved,
      DisputeStatus.resolved,
    ];
    for (const [index, status] of disputeStatuses.entries()) {
      const disputeBuyer = index === 0 ? buyer : await createUser(RoleName.user);
      const dispute = await prisma.dispute.create({
        data: {
          orderId: order.id,
          orderItemId: orderItem.id,
          productId: baseProduct.id,
          buyerId: disputeBuyer.id,
          sellerId: seller.id,
          reason: DisputeReason.other,
          description: `Dispute ${index}`,
          status,
        },
      });
      if (index === 0) actionableDisputeId = dispute.id;
    }

    const wallet = await prisma.sellerWallet.create({
      data: { sellerId: seller.id, availableBalance: 1_000_000 },
    });
    await prisma.sellerTransaction.createMany({
      data: [
        {
          sellerId: seller.id,
          walletId: wallet.id,
          orderId: order.id,
          orderItemId: extraOrderItems[5].id,
          productId: baseProduct.id,
          paymentId: payment.id,
          grossAmount: 100_000,
          platformFee: 0,
          platformFeeRate: 0,
          netAmount: 100_000,
          type: "sale",
          status: "pending",
        },
        {
          sellerId: seller.id,
          walletId: wallet.id,
          orderId: order.id,
          orderItemId: extraOrderItems[4].id,
          productId: baseProduct.id,
          paymentId: payment.id,
          grossAmount: 100_000,
          platformFee: 0,
          platformFeeRate: 0,
          netAmount: 100_000,
          type: "sale",
          status: "held",
        },
        {
          sellerId: seller.id,
          walletId: wallet.id,
          orderId: order.id,
          orderItemId: orderItem.id,
          productId: baseProduct.id,
          paymentId: payment.id,
          grossAmount: 100_000,
          platformFee: 0,
          platformFeeRate: 0,
          netAmount: 100_000,
          type: "sale",
          status: "held",
        },
      ],
    });
    const payoutStatuses = [
      PayoutRequestStatus.pending,
      PayoutRequestStatus.pending,
      PayoutRequestStatus.approved,
      PayoutRequestStatus.approved,
      PayoutRequestStatus.approved,
      PayoutRequestStatus.paid,
      PayoutRequestStatus.rejected,
    ];
    for (const [index, status] of payoutStatuses.entries()) {
      const payout = await prisma.payoutRequest.create({
        data: {
          sellerId: seller.id,
          walletId: wallet.id,
          amount: 50_000,
          status,
          bankName: "Integration Bank",
          bankAccountNumber: `100000${index}`,
          bankAccountName: "ACTION QUEUE SELLER",
        },
      });
      if (index === 0) pendingPayoutId = payout.id;
    }

    const productReportStatuses = [
      ...Array(4).fill(ProductReportStatus.pending),
      ...Array(2).fill(ProductReportStatus.reviewing),
      ...Array(3).fill(ProductReportStatus.resolved),
      ProductReportStatus.rejected,
    ] as ProductReportStatus[];
    for (const [index, status] of productReportStatuses.entries()) {
      const productReport = await prisma.productReport.create({
        data: {
          reporterId: buyer.id,
          productId: baseProduct.id,
          sellerId: seller.id,
          reason: ProductReportReason.other,
          description: `Product report ${index}`,
          status,
        },
      });
      if (index === 0) actionableProductReportId = productReport.id;
    }

    const conversation = await prisma.conversation.create({
      data: {
        buyerId: buyer.id,
        sellerId: seller.id,
        productId: baseProduct.id,
      },
    });
    const chatReportStatuses = [
      ConversationReportStatus.OPEN,
      ConversationReportStatus.OPEN,
      ConversationReportStatus.PROCESSING,
      ConversationReportStatus.RESOLVED,
      ConversationReportStatus.REJECTED,
    ];
    for (const [index, status] of chatReportStatuses.entries()) {
      const chatReport = await prisma.conversationReport.create({
        data: {
          conversationId: conversation.id,
          reporterId: buyer.id,
          reason: `Chat report ${index}`,
          status,
        },
      });
      if (index === 0) actionableChatReportId = chatReport.id;
    }
  }

  function tokenFor(userId: string) {
    return jwtService.sign({ sub: userId });
  }

  async function requestActionCounts(token?: string) {
    return fetch(`${baseUrl}/api/admin/action-counts`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  }

  async function requestSellerActionCounts(token?: string) {
    return fetch(`${baseUrl}/api/seller/action-counts`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  }

  it("counts only actionable business statuses and preserves payout stages", async () => {
    const response = await requestActionCounts(tokenFor(adminId));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      sellersPending: 1,
      refundsActionable: 3,
      sellerTransactionsActionable: 2,
      disputes: 3,
      payouts: {
        pendingReview: 2,
        reconciliation: 0,
        approvedAwaitingPayment: 3,
        totalActionable: 5,
      },
      productReports: 6,
      chatReports: 3,
      pendingProducts: 5,
      messengerConversationsActionable: 0,
      total: 28,
    });
  });

  it("reflects authoritative status transitions without client-side decrements", async () => {
    await prisma.dispute.update({
      where: { id: actionableDisputeId },
      data: { status: DisputeStatus.resolved },
    });
    await prisma.payoutRequest.update({
      where: { id: pendingPayoutId },
      data: { status: PayoutRequestStatus.approved },
    });

    let response = await requestActionCounts(tokenFor(adminId));
    expect(await response.json()).toMatchObject({
      sellersPending: 1,
      refundsActionable: 3,
      sellerTransactionsActionable: 2,
      disputes: 2,
      payouts: {
        pendingReview: 1,
        approvedAwaitingPayment: 4,
        totalActionable: 5,
      },
      total: 27,
    });

    await Promise.all([
      prisma.payoutRequest.update({
        where: { id: pendingPayoutId },
        data: { status: PayoutRequestStatus.paid },
      }),
      prisma.productReport.update({
        where: { id: actionableProductReportId },
        data: { status: ProductReportStatus.resolved },
      }),
      prisma.conversationReport.update({
        where: { id: actionableChatReportId },
        data: { status: ConversationReportStatus.RESOLVED },
      }),
      prisma.product.update({
        where: { id: pendingProductId },
        data: { status: ProductStatus.approved },
      }),
    ]);

    response = await requestActionCounts(tokenFor(adminId));
    expect(await response.json()).toMatchObject({
      sellersPending: 1,
      refundsActionable: 3,
      sellerTransactionsActionable: 2,
      disputes: 2,
      payouts: { totalActionable: 4 },
      productReports: 5,
      chatReports: 2,
      pendingProducts: 4,
      total: 23,
    });
  });

  it("scopes seller action counts to the authenticated seller", async () => {
    await expect(
      sellerService.actionCounts(sellerUserId, RoleName.seller),
    ).resolves.toEqual({ disputes: 3, productsNeedAttention: 0 });

    const response = await requestSellerActionCounts(tokenFor(sellerUserId));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      disputes: 3,
      productsNeedAttention: 0,
    });
  });

  it("protects seller action counts from buyers and anonymous callers", async () => {
    expect((await requestSellerActionCounts(tokenFor(buyerId))).status).toBe(403);
    expect((await requestSellerActionCounts()).status).toBe(401);
  });

  it.each([
    ["seller", () => sellerUserId],
    ["buyer", () => buyerId],
  ])("rejects an authenticated %s", async (_label, userId) => {
    const response = await requestActionCounts(tokenFor(userId()));
    expect(response.status).toBe(403);
  });

  it("rejects an unauthenticated request", async () => {
    const response = await requestActionCounts();
    expect(response.status).toBe(401);
  });
});
