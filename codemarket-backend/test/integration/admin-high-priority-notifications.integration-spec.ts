import { randomUUID } from "crypto";
import { ConflictException } from "@nestjs/common";
import {
  AdminNotificationDeliveryStatus,
  ConversationReportStatus,
  DisputeReason,
  OrderStatus,
  PayoutRequestStatus,
  ProductStatus,
  RoleName,
  SellerTransactionStatus,
  SellerTransactionType,
  SellerStatus,
} from "@prisma/client";
import { ChatService } from "../../src/chat/chat.service";
import { DisputesService } from "../../src/disputes/disputes.service";
import { AdminNotificationDeliveryWorker } from "../../src/notifications/admin-notification-delivery.worker";
import { AdminNotificationService } from "../../src/notifications/admin-notification.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SellerApprovalService } from "../../src/seller/seller-approval.service";
import { WalletService } from "../../src/wallet/wallet.service";

describe("Admin high-priority notification wiring (MySQL integration)", () => {
  const prisma = new PrismaService();
  const config: Record<string, string | undefined> = {
    NODE_ENV: "test",
    ADMIN_NOTIFICATION_EMAIL: "admin@integration.test",
    ADMIN_NOTIFICATION_MAX_ATTEMPTS: "1",
    FRONTEND_URL: "http://localhost:3000",
  };
  const configService = {
    get: jest.fn((key: string) => config[key]),
  };
  const mailService = {
    isConfigured: jest.fn(() => true),
    sendNotificationEmail: jest.fn(async (_payload: any) => undefined),
    sendSellerPayoutPaidEmail: jest.fn(async (_payload: any) => undefined),
  };
  const adminNotifications = new AdminNotificationService(
    prisma,
    configService as any,
    mailService as any,
  );
  const worker = new AdminNotificationDeliveryWorker(
    prisma,
    configService as any,
    mailService as any,
  );
  const sellerApprovalService = new SellerApprovalService(prisma);
  const walletService = new WalletService(
    prisma,
    mailService as any,
    adminNotifications,
    undefined,
    {
      upload: async (_id: string, file: any) => ({
        key: `payouts/${_id}/${randomUUID()}.pdf`,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
      }),
      compensate: async () => undefined,
    } as any,
  );
  function markPaidWithProof(
    actorId: string,
    payoutId: string,
    dto: { payoutReference?: string },
  ) {
    const buffer = Buffer.from("%PDF-1.4 fixture");
    return walletService.markPayoutPaid(actorId, payoutId, dto, {
      buffer,
      size: buffer.length,
      originalname: "receipt.pdf",
      mimetype: "application/pdf",
    });
  }
  const disputesService = new DisputesService(
    prisma,
    adminNotifications,
    sellerApprovalService,
    walletService,
  );
  const chatService = new ChatService(
    prisma,
    {} as any,
    adminNotifications,
    sellerApprovalService,
  );
  let sequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
    sequence = 0;
    config.ADMIN_NOTIFICATION_EMAIL = "admin@integration.test";
    mailService.isConfigured.mockReset().mockReturnValue(true);
    mailService.sendNotificationEmail.mockReset().mockResolvedValue(undefined);
    mailService.sendSellerPayoutPaidEmail
      .mockReset()
      .mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  async function resetDatabase() {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.conversationReport.deleteMany();
    await prisma.message.deleteMany();
    await prisma.quickReply.deleteMany();
    await prisma.conversation.deleteMany();
    await prisma.disputeComment.deleteMany();
    await prisma.dispute.deleteMany();
    await prisma.sellerTransaction.deleteMany();
    await prisma.payoutIssue.deleteMany();
    await prisma.payoutPaymentProof.deleteMany();
    await prisma.payoutRequest.deleteMany();
    await prisma.sellerPayoutMethod.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.couponRedemption.deleteMany();
    await prisma.couponUserUsage.deleteMany();
    await prisma.download.deleteMany();
    await prisma.review.deleteMany();
    await prisma.productReport.deleteMany();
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
        email: `${roleName}-${sequence}@integration.test`,
        username: `${roleName}-${sequence}`,
        fullName: `${roleName} ${sequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function createFixture() {
    const sellerUser = await createUser(RoleName.seller);
    const buyer = await createUser(RoleName.user);
    const outsider = await createUser(RoleName.user);
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: `Priority Shop ${sequence}`,
        slug: `priority-shop-${sequence}`,
        status: SellerStatus.approved,
      },
    });
    const category = await prisma.category.create({
      data: {
        name: `Priority Category ${sequence}`,
        slug: `priority-category-${sequence}`,
      },
    });
    const product = await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: `Priority Product ${sequence}`,
        slug: `priority-product-${sequence}`,
        description: "Integration product",
        price: 100_000,
        status: ProductStatus.approved,
      },
    });
    const order = await prisma.order.create({
      data: {
        userId: buyer.id,
        orderNumber: `PRIORITY-${sequence}`,
        status: OrderStatus.paid,
        subtotal: 100_000,
        total: 100_000,
        paidAt: new Date(),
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
        quantity: 1,
        totalPrice: 100_000,
      },
    });
    const wallet = await prisma.sellerWallet.create({
      data: {
        sellerId: seller.id,
        availableBalance: 500_000,
        totalRevenue: 500_000,
      },
    });
    await prisma.sellerPayoutMethod.create({
      data: {
        sellerId: seller.id,
        bankName: "Integration Bank",
        bankBin: "999999",
        bankAccountNumber: "1234567890",
        bankAccountName: "INTEGRATION SELLER",
      },
    });
    const conversation = await prisma.conversation.create({
      data: {
        buyerId: buyer.id,
        sellerId: seller.id,
        productId: product.id,
      },
    });

    return {
      sellerUser,
      buyer,
      outsider,
      seller,
      product,
      order,
      orderItem,
      wallet,
      conversation,
    };
  }

  async function delivery(idempotencyKey: string) {
    return prisma.adminNotificationDelivery.findUniqueOrThrow({
      where: { idempotencyKey },
    });
  }

  function mockFiveSecondSmtp() {
    mailService.sendNotificationEmail.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 5_000)),
    );
  }

  function restoreFastSmtp() {
    mailService.sendNotificationEmail.mockReset().mockResolvedValue(undefined);
  }

  const disputeInput = (
    fixture: Awaited<ReturnType<typeof createFixture>>,
  ) => ({
    orderId: fixture.order.id,
    orderItemId: fixture.orderItem.id,
    reason: DisputeReason.download_failed,
    description: "The purchased source archive cannot be downloaded.",
  });

  it("creates a dispute and queues notification without waiting for five-second SMTP", async () => {
    const fixture = await createFixture();
    mockFiveSecondSmtp();
    const startedAt = Date.now();
    const dispute = await disputesService.create(
      fixture.buyer.id,
      disputeInput(fixture),
    );
    expect(Date.now() - startedAt).toBeLessThan(4_500);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();

    const duplicate = await adminNotifications.disputeOpened(dispute.id);
    const pending = await delivery(`admin:dispute-opened:${dispute.id}`);

    expect(duplicate.status).toBe("DUPLICATE");
    expect(pending).toMatchObject({
      eventType: "DISPUTE_OPENED",
      entityId: dispute.id,
      status: AdminNotificationDeliveryStatus.PENDING,
      attempts: 0,
    });
    restoreFastSmtp();
    await worker.processOnce();
    const sent = await delivery(`admin:dispute-opened:${dispute.id}`);
    expect(sent.status).toBe(AdminNotificationDeliveryStatus.SENT);
    expect(sent.sentAt).toBeInstanceOf(Date);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "admin@integration.test",
        ctaUrl: `http://localhost:3000/admin/disputes/${dispute.id}`,
      }),
    );
  });

  it("rejects a duplicate dispute without a second notification", async () => {
    const fixture = await createFixture();
    await disputesService.create(fixture.buyer.id, disputeInput(fixture));

    await expect(
      disputesService.create(fixture.buyer.id, disputeInput(fixture)),
    ).rejects.toThrow();
    expect(await prisma.dispute.count()).toBe(1);
    expect(await prisma.adminNotificationDelivery.count()).toBe(1);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("keeps a created dispute when SMTP fails", async () => {
    const fixture = await createFixture();
    mailService.sendNotificationEmail.mockRejectedValueOnce(
      new Error("SMTP unavailable"),
    );

    const dispute = await disputesService.create(
      fixture.buyer.id,
      disputeInput(fixture),
    );
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    await worker.processOnce();
    const stored = await delivery(`admin:dispute-opened:${dispute.id}`);

    expect(await prisma.dispute.count({ where: { id: dispute.id } })).toBe(1);
    expect(stored.status).toBe(AdminNotificationDeliveryStatus.FAILED);
    expect(stored.attempts).toBe(1);
  });

  it("keeps a created dispute and records SKIPPED without an Admin recipient", async () => {
    const fixture = await createFixture();
    config.ADMIN_NOTIFICATION_EMAIL = "";

    const dispute = await disputesService.create(
      fixture.buyer.id,
      disputeInput(fixture),
    );
    const stored = await delivery(`admin:dispute-opened:${dispute.id}`);

    expect(await prisma.dispute.count({ where: { id: dispute.id } })).toBe(1);
    expect(stored.status).toBe(AdminNotificationDeliveryStatus.SKIPPED);
    expect(stored.attempts).toBe(0);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("creates a payout and queues notification without waiting for five-second SMTP", async () => {
    const fixture = await createFixture();
    mockFiveSecondSmtp();
    const startedAt = Date.now();
    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 50_000, idempotencyKey: "payout-attempt-00000001" },
    );
    expect(Date.now() - startedAt).toBeLessThan(4_500);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();

    const duplicate = await adminNotifications.payoutRequested(payout.id);
    const pending = await delivery(`admin:payout-requested:${payout.id}`);

    expect(duplicate.status).toBe("DUPLICATE");
    expect(pending).toMatchObject({
      eventType: "PAYOUT_REQUESTED",
      entityId: payout.id,
      status: AdminNotificationDeliveryStatus.PENDING,
      attempts: 0,
    });
    restoreFastSmtp();
    await worker.processOnce();
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
    const mailPayload = mailService.sendNotificationEmail.mock.calls[0][0];
    expect(mailPayload.ctaUrl).toBe(
      `http://localhost:3000/admin/payouts/${payout.id}`,
    );
    expect(mailPayload.body).not.toContain("1234567890");
  });

  it("returns one payout and one email for concurrent requests with the same retry key", async () => {
    const fixture = await createFixture();
    const input = {
      amount: 50_000,
      idempotencyKey: "payout-logical-retry-0001",
    };

    const [first, second] = await Promise.all([
      walletService.createPayoutRequest(fixture.sellerUser.id, input),
      walletService.createPayoutRequest(fixture.sellerUser.id, input),
    ]);

    expect(second.id).toBe(first.id);
    expect(await prisma.payoutRequest.count()).toBe(1);
    expect(await prisma.adminNotificationDelivery.count()).toBe(1);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    await worker.processOnce();
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
  });

  it("serializes different payout keys so concurrent requests cannot exceed the daily limit", async () => {
    const fixture = await createFixture();
    const previousLimit = process.env.SELLER_DAILY_PAYOUT_LIMIT;
    process.env.SELLER_DAILY_PAYOUT_LIMIT = "100000";
    try {
      const results = await Promise.allSettled([
        walletService.createPayoutRequest(fixture.sellerUser.id, {
          amount: 100_000,
          idempotencyKey: "daily-limit-race-first-0001",
        }),
        walletService.createPayoutRequest(fixture.sellerUser.id, {
          amount: 100_000,
          idempotencyKey: "daily-limit-race-second-0002",
        }),
      ]);

      expect(
        results.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(1);
      expect(
        results.filter((result) => result.status === "rejected"),
      ).toHaveLength(1);
      const committed = await prisma.payoutRequest.findMany({
        where: { sellerId: fixture.seller.id },
      });
      expect(committed).toHaveLength(1);
      expect(
        committed.reduce((sum, payout) => sum + Number(payout.amount), 0),
      ).toBe(100_000);
    } finally {
      if (previousLimit === undefined) {
        delete process.env.SELLER_DAILY_PAYOUT_LIMIT;
      } else {
        process.env.SELLER_DAILY_PAYOUT_LIMIT = previousLimit;
      }
    }
  });

  it("keeps a paid payout terminal and applies its wallet ledger exactly once", async () => {
    const fixture = await createFixture();
    const admin = await createUser(RoleName.admin);
    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 100_000, idempotencyKey: "paid-terminal-state-0001" },
    );
    await walletService.approvePayout(admin.id, payout.id);

    const paidResults = await Promise.all([
      markPaidWithProof(admin.id, payout.id, {
        payoutReference: "BANK-PAID-0001",
      }),
      markPaidWithProof(admin.id, payout.id, {
        payoutReference: "BANK-PAID-0001",
      }),
    ]);
    expect(paidResults.every((result) => result.status === "paid")).toBe(true);

    await expect(
      walletService.approvePayout(admin.id, payout.id),
    ).rejects.toThrow();
    await expect(
      walletService.rejectPayout(admin.id, payout.id, {
        adminNote: "stale reject",
      }),
    ).rejects.toThrow();

    const [stored, wallet, ledgers] = await Promise.all([
      prisma.payoutRequest.findUniqueOrThrow({ where: { id: payout.id } }),
      prisma.sellerWallet.findUniqueOrThrow({
        where: { id: fixture.wallet.id },
      }),
      prisma.sellerTransaction.findMany({
        where: { payoutRequestId: payout.id },
      }),
    ]);
    expect(stored.status).toBe(PayoutRequestStatus.paid);
    expect(Number(wallet.availableBalance)).toBe(400_000);
    expect(Number(wallet.withdrawnBalance)).toBe(100_000);
    expect(ledgers).toHaveLength(1);
    expect(ledgers[0]).toMatchObject({
      type: SellerTransactionType.payout,
      status: SellerTransactionStatus.paid,
    });
    expect(Number(ledgers[0].netAmount)).toBe(100_000);
    await expect(
      prisma.sellerTransaction.create({
        data: {
          payoutRequestId: payout.id,
          sellerId: fixture.seller.id,
          walletId: fixture.wallet.id,
          grossAmount: 100_000,
          platformFee: 0,
          platformFeeRate: 0,
          netAmount: 100_000,
          type: SellerTransactionType.payout,
          status: SellerTransactionStatus.paid,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("allows only one concurrent pending payout transition", async () => {
    const fixture = await createFixture();
    const firstAdmin = await createUser(RoleName.admin);
    const secondAdmin = await createUser(RoleName.admin);
    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 50_000, idempotencyKey: "approve-reject-race-0001" },
    );

    const results = await Promise.allSettled([
      walletService.approvePayout(firstAdmin.id, payout.id),
      walletService.rejectPayout(secondAdmin.id, payout.id, {
        adminNote: "concurrent rejection",
      }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    const stored = await prisma.payoutRequest.findUniqueOrThrow({
      where: { id: payout.id },
    });
    expect([
      PayoutRequestStatus.approved,
      PayoutRequestStatus.rejected,
    ]).toContain(stored.status);
  });

  it("does not regress or double debit when reject races mark-paid", async () => {
    const fixture = await createFixture();
    const firstAdmin = await createUser(RoleName.admin);
    const secondAdmin = await createUser(RoleName.admin);
    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 100_000, idempotencyKey: "reject-paid-race-0001" },
    );
    await walletService.approvePayout(firstAdmin.id, payout.id);

    await Promise.allSettled([
      walletService.rejectPayout(secondAdmin.id, payout.id, {
        adminNote: "concurrent with payment",
      }),
      markPaidWithProof(firstAdmin.id, payout.id, {
        payoutReference: "RACE-PAID-0001",
      }),
    ]);

    const [stored, wallet, ledgerCount] = await Promise.all([
      prisma.payoutRequest.findUniqueOrThrow({ where: { id: payout.id } }),
      prisma.sellerWallet.findUniqueOrThrow({
        where: { id: fixture.wallet.id },
      }),
      prisma.sellerTransaction.count({
        where: { payoutRequestId: payout.id },
      }),
    ]);
    expect([PayoutRequestStatus.rejected, PayoutRequestStatus.paid]).toContain(
      stored.status,
    );
    if (stored.status === PayoutRequestStatus.paid) {
      expect(Number(wallet.availableBalance)).toBe(400_000);
      expect(Number(wallet.withdrawnBalance)).toBe(100_000);
      expect(ledgerCount).toBe(1);
    } else {
      expect(Number(wallet.availableBalance)).toBe(500_000);
      expect(Number(wallet.withdrawnBalance)).toBe(0);
      expect(ledgerCount).toBe(0);
    }
  });

  it("keeps concurrent approve and mark-paid within valid state transitions", async () => {
    const fixture = await createFixture();
    const admin = await createUser(RoleName.admin);
    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 50_000, idempotencyKey: "approve-paid-race-0001" },
    );

    await Promise.allSettled([
      walletService.approvePayout(admin.id, payout.id),
      markPaidWithProof(admin.id, payout.id, {
        payoutReference: "APPROVE-PAID-RACE-0001",
      }),
    ]);

    const [stored, wallet, ledgerCount] = await Promise.all([
      prisma.payoutRequest.findUniqueOrThrow({ where: { id: payout.id } }),
      prisma.sellerWallet.findUniqueOrThrow({
        where: { id: fixture.wallet.id },
      }),
      prisma.sellerTransaction.count({
        where: { payoutRequestId: payout.id },
      }),
    ]);
    expect([PayoutRequestStatus.approved, PayoutRequestStatus.paid]).toContain(
      stored.status,
    );
    expect(ledgerCount).toBe(
      stored.status === PayoutRequestStatus.paid ? 1 : 0,
    );
    expect(Number(wallet.availableBalance)).toBe(
      stored.status === PayoutRequestStatus.paid ? 450_000 : 500_000,
    );
  });

  it("supports the valid pending to rejected transition without a ledger effect", async () => {
    const fixture = await createFixture();
    const admin = await createUser(RoleName.admin);
    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 50_000, idempotencyKey: "pending-rejected-0001" },
    );

    const rejected = await walletService.rejectPayout(admin.id, payout.id, {
      adminNote: "invalid bank details",
    });
    expect(rejected.status).toBe(PayoutRequestStatus.rejected);
    expect(
      await prisma.sellerTransaction.count({
        where: { payoutRequestId: payout.id },
      }),
    ).toBe(0);
  });

  it("rolls back payout paid status and wallet debit when ledger insertion fails", async () => {
    const fixture = await createFixture();
    const admin = await createUser(RoleName.admin);
    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 50_000, idempotencyKey: "payout-ledger-rollback-0001" },
    );
    await walletService.approvePayout(admin.id, payout.id);
    await prisma.sellerTransaction.create({
      data: {
        payoutRequestId: payout.id,
        sellerId: fixture.seller.id,
        walletId: fixture.wallet.id,
        grossAmount: 50_000,
        platformFee: 0,
        platformFeeRate: 0,
        netAmount: 50_000,
        type: SellerTransactionType.payout,
        status: SellerTransactionStatus.paid,
      },
    });

    await expect(
      markPaidWithProof(admin.id, payout.id, {
        payoutReference: "ROLLBACK-0001",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    const [stored, wallet] = await Promise.all([
      prisma.payoutRequest.findUniqueOrThrow({ where: { id: payout.id } }),
      prisma.sellerWallet.findUniqueOrThrow({
        where: { id: fixture.wallet.id },
      }),
    ]);
    expect(stored.status).toBe(PayoutRequestStatus.approved);
    expect(Number(wallet.availableBalance)).toBe(500_000);
    expect(Number(wallet.withdrawnBalance)).toBe(0);
  });

  it("rejects an underfunded payout without a notification", async () => {
    const fixture = await createFixture();
    await prisma.sellerWallet.update({
      where: { id: fixture.wallet.id },
      data: { availableBalance: 0 },
    });

    await expect(
      walletService.createPayoutRequest(fixture.sellerUser.id, {
        amount: 50_000,
        idempotencyKey: "payout-underfunded-0001",
      }),
    ).rejects.toThrow();
    expect(await prisma.payoutRequest.count()).toBe(0);
    expect(await prisma.adminNotificationDelivery.count()).toBe(0);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("keeps a pending payout when SMTP fails", async () => {
    const fixture = await createFixture();
    mailService.sendNotificationEmail.mockRejectedValueOnce(
      new Error("SMTP unavailable"),
    );

    const payout = await walletService.createPayoutRequest(
      fixture.sellerUser.id,
      { amount: 50_000, idempotencyKey: "payout-smtp-failure-0001" },
    );
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    await worker.processOnce();
    const stored = await delivery(`admin:payout-requested:${payout.id}`);
    const persisted = await prisma.payoutRequest.findUniqueOrThrow({
      where: { id: payout.id },
    });

    expect(persisted.status).toBe("pending");
    expect(stored.status).toBe(AdminNotificationDeliveryStatus.FAILED);
    expect(stored.attempts).toBe(1);
  });

  it("creates a chat report and queues notification without waiting for five-second SMTP", async () => {
    const fixture = await createFixture();
    await prisma.message.create({
      data: {
        conversationId: fixture.conversation.id,
        senderId: fixture.buyer.id,
        content: "PRIVATE CHAT HISTORY",
      },
    });

    mockFiveSecondSmtp();
    const startedAt = Date.now();
    const report = await chatService.reportConversation(fixture.buyer.id, {
      conversationId: fixture.conversation.id,
      reason: "The seller requested contact outside the platform.",
    });
    expect(Date.now() - startedAt).toBeLessThan(4_500);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    const duplicate = await adminNotifications.conversationReported(report.id);
    const pending = await delivery(`admin:conversation-reported:${report.id}`);

    expect(duplicate.status).toBe("DUPLICATE");
    expect(pending).toMatchObject({
      eventType: "CONVERSATION_REPORTED",
      entityId: report.id,
      status: AdminNotificationDeliveryStatus.PENDING,
      attempts: 0,
    });
    restoreFastSmtp();
    await worker.processOnce();
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
    const mailPayload = mailService.sendNotificationEmail.mock.calls[0][0];
    expect(mailPayload.ctaUrl).toBe(
      `http://localhost:3000/admin/chat-reports/${report.id}`,
    );
    expect(mailPayload.body).not.toContain("PRIVATE CHAT HISTORY");
  });

  it("rejects a non-participant chat report without a notification", async () => {
    const fixture = await createFixture();

    await expect(
      chatService.reportConversation(fixture.outsider.id, {
        conversationId: fixture.conversation.id,
        reason: "Unauthorized report attempt.",
      }),
    ).rejects.toThrow();
    expect(await prisma.conversationReport.count()).toBe(0);
    expect(await prisma.adminNotificationDelivery.count()).toBe(0);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("treats OPEN and PROCESSING reports as active and sends no duplicate email", async () => {
    const fixture = await createFixture();
    const report = await chatService.reportConversation(fixture.buyer.id, {
      conversationId: fixture.conversation.id,
      reason: "First active conversation report.",
    });
    await prisma.conversationReport.update({
      where: { id: report.id },
      data: { status: ConversationReportStatus.PROCESSING, openKey: null },
    });

    await expect(
      chatService.reportConversation(fixture.sellerUser.id, {
        conversationId: fixture.conversation.id,
        reason: "Second active conversation report.",
      }),
    ).rejects.toThrow();
    expect(await prisma.conversationReport.count()).toBe(1);
    expect(await prisma.adminNotificationDelivery.count()).toBe(1);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("keeps a conversation report when SMTP fails", async () => {
    const fixture = await createFixture();
    mailService.sendNotificationEmail.mockRejectedValueOnce(
      new Error("SMTP unavailable"),
    );

    const report = await chatService.reportConversation(fixture.buyer.id, {
      conversationId: fixture.conversation.id,
      reason: "Conversation report with SMTP failure.",
    });
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    await worker.processOnce();
    const stored = await delivery(`admin:conversation-reported:${report.id}`);

    expect(
      await prisma.conversationReport.count({ where: { id: report.id } }),
    ).toBe(1);
    expect(stored.status).toBe(AdminNotificationDeliveryStatus.FAILED);
    expect(stored.attempts).toBe(1);
  });
});
