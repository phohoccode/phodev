import {
  AdminNotificationDeliveryStatus,
  ConversationReportStatus,
  DisputeReason,
  OrderStatus,
  ProductStatus,
  RoleName,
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
  );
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
    await prisma.payoutRequest.deleteMany();
    await prisma.sellerPayoutMethod.deleteMany();
    await prisma.sellerTransaction.deleteMany();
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
