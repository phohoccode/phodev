import {
  DisputeReason,
  DisputeStatus,
  OrderStatus,
  ProductStatus,
  RoleName,
  SellerStatus,
  SellerTransactionStatus,
  SellerTransactionType,
} from "@prisma/client";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SellerTransactionReleaseWorker } from "../../src/wallet/seller-transaction-release.worker";
import { WalletService } from "../../src/wallet/wallet.service";

describe("Automatic seller transaction release (MySQL integration)", () => {
  const prisma = new PrismaService();
  const config: Record<string, string | undefined> = {
    NODE_ENV: "test",
    SELLER_TRANSACTION_RELEASE_BATCH_SIZE: "50",
  };
  const configService = { get: jest.fn((key: string) => config[key]) };
  const mailService = {};
  const adminNotificationService = {};
  const walletService = new WalletService(
    prisma,
    mailService as any,
    adminNotificationService as any,
  );
  const worker = new SellerTransactionReleaseWorker(
    prisma,
    configService as any,
    walletService,
  );
  const secondWorker = new SellerTransactionReleaseWorker(
    prisma,
    configService as any,
    walletService,
  );
  let sequence = 0;

  beforeAll(async () => prisma.$connect());

  beforeEach(async () => {
    await resetDatabase();
    sequence = 0;
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  async function resetDatabase() {
    await prisma.auditLog.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.disputeComment.deleteMany();
    await prisma.dispute.deleteMany();
    await prisma.sellerTransaction.deleteMany();
    await prisma.payoutRequest.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.sellerWallet.deleteMany();
    await prisma.productFile.deleteMany();
    await prisma.productImage.deleteMany();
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
        email: `${roleName}-${sequence}@release.integration.test`,
        username: `${roleName}-${sequence}-release`,
        fullName: `${roleName} ${sequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function createFixture(
    overrides: Partial<{
      status: SellerTransactionStatus;
      availableAt: Date | null;
      netAmount: number;
    }> = {},
  ) {
    const buyer = await createUser(RoleName.user);
    const sellerUser = await createUser(RoleName.seller);
    const admin = await createUser(RoleName.admin);
    const suffix = ++sequence;
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: `Release Shop ${suffix}`,
        slug: `release-shop-${suffix}`,
        status: SellerStatus.approved,
      },
    });
    const category = await prisma.category.create({
      data: {
        name: `Release Category ${suffix}`,
        slug: `release-category-${suffix}`,
      },
    });
    const product = await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: `Release Product ${suffix}`,
        slug: `release-product-${suffix}`,
        description: "Automatic release integration fixture",
        price: 100_000,
        status: ProductStatus.approved,
        approvedAt: new Date(),
        publishedAt: new Date(),
      },
    });
    const order = await prisma.order.create({
      data: {
        userId: buyer.id,
        orderNumber: `REL-${suffix}`,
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
        totalPrice: 100_000,
      },
    });
    const status = overrides.status ?? SellerTransactionStatus.pending;
    const netAmount = overrides.netAmount ?? 90_000;
    const wallet = await prisma.sellerWallet.create({
      data: {
        sellerId: seller.id,
        totalRevenue: netAmount,
        pendingBalance:
          status === SellerTransactionStatus.pending ? netAmount : 0,
        heldBalance:
          status === SellerTransactionStatus.held ? netAmount : 0,
        availableBalance:
          status === SellerTransactionStatus.available ? netAmount : 0,
      },
    });
    const transaction = await prisma.sellerTransaction.create({
      data: {
        sellerId: seller.id,
        walletId: wallet.id,
        orderId: order.id,
        orderItemId: orderItem.id,
        productId: product.id,
        grossAmount: 100_000,
        platformFee: 10_000,
        platformFeeRate: 10,
        netAmount,
        type: SellerTransactionType.sale,
        status,
        availableAt:
          overrides.availableAt === undefined
            ? new Date(Date.now() - 60_000)
            : overrides.availableAt,
        releasedAt:
          status === SellerTransactionStatus.available ? new Date() : null,
      },
    });
    return {
      buyer,
      seller,
      admin,
      product,
      order,
      orderItem,
      wallet,
      transaction,
      netAmount,
    };
  }

  async function createDispute(
    fixture: Awaited<ReturnType<typeof createFixture>>,
    status: DisputeStatus,
  ) {
    return prisma.dispute.create({
      data: {
        orderId: fixture.order.id,
        orderItemId: fixture.orderItem.id,
        productId: fixture.product.id,
        buyerId: fixture.buyer.id,
        sellerId: fixture.seller.id,
        reason: DisputeReason.other,
        description: "Release integration dispute",
        status,
      },
    });
  }

  async function expectBalances(
    fixture: Awaited<ReturnType<typeof createFixture>>,
    expected: { pending: number; held: number; available: number },
  ) {
    const wallet = await prisma.sellerWallet.findUniqueOrThrow({
      where: { id: fixture.wallet.id },
    });
    expect(Number(wallet.pendingBalance)).toBe(expected.pending);
    expect(Number(wallet.heldBalance)).toBe(expected.held);
    expect(Number(wallet.availableBalance)).toBe(expected.available);
  }

  it("does not release a transaction before availableAt", async () => {
    const fixture = await createFixture({
      availableAt: new Date(Date.now() + 60_000),
    });

    const result = await worker.processOnce(new Date());
    const transaction = await prisma.sellerTransaction.findUniqueOrThrow({
      where: { id: fixture.transaction.id },
    });

    expect(result.eligible).toBe(0);
    expect(transaction.status).toBe(SellerTransactionStatus.pending);
    await expectBalances(fixture, {
      pending: fixture.netAmount,
      held: 0,
      available: 0,
    });
  });

  it("atomically releases a matured transaction", async () => {
    const fixture = await createFixture();

    const result = await worker.processOnce(new Date());
    const transaction = await prisma.sellerTransaction.findUniqueOrThrow({
      where: { id: fixture.transaction.id },
    });

    expect(result.released).toBe(1);
    expect(transaction.status).toBe(SellerTransactionStatus.available);
    expect(transaction.releasedAt).toBeInstanceOf(Date);
    expect(transaction.releasedByAdminId).toBeNull();
    await expectBalances(fixture, {
      pending: 0,
      held: 0,
      available: fixture.netAmount,
    });
  });

  it.each([DisputeStatus.open, DisputeStatus.in_review])(
    "does not release a matured transaction blocked by dispute status %s",
    async (status) => {
      const fixture = await createFixture();
      await createDispute(fixture, status);

      const result = await worker.processOnce(new Date());
      const transaction = await prisma.sellerTransaction.findUniqueOrThrow({
        where: { id: fixture.transaction.id },
      });

      expect(result.blockedByDispute).toBe(1);
      expect(transaction.status).toBe(SellerTransactionStatus.held);
      expect(transaction.releasedAt).toBeNull();
      await expectBalances(fixture, {
        pending: 0,
        held: fixture.netAmount,
        available: 0,
      });
    },
  );

  it("skips a manually held transaction even after availableAt", async () => {
    const fixture = await createFixture({
      status: SellerTransactionStatus.held,
    });

    const result = await worker.processOnce(new Date());
    const transaction = await prisma.sellerTransaction.findUniqueOrThrow({
      where: { id: fixture.transaction.id },
    });

    expect(result.eligible).toBe(0);
    expect(transaction.status).toBe(SellerTransactionStatus.held);
    await expectBalances(fixture, {
      pending: 0,
      held: fixture.netAmount,
      available: 0,
    });
  });

  it("is idempotent across repeated worker cycles", async () => {
    const fixture = await createFixture();

    const first = await worker.processOnce(new Date());
    const second = await worker.processOnce(new Date());

    expect(first.released).toBe(1);
    expect(second.eligible).toBe(0);
    await expectBalances(fixture, {
      pending: 0,
      held: 0,
      available: fixture.netAmount,
    });
    expect(
      await prisma.auditLog.count({
        where: {
          action: "seller_transaction.auto_released",
          entityId: fixture.transaction.id,
        },
      }),
    ).toBe(1);
  });

  it("allows only one effective release across concurrent workers", async () => {
    const fixture = await createFixture();

    const results = await Promise.all([
      worker.processOnce(new Date()),
      secondWorker.processOnce(new Date()),
    ]);

    expect(results.reduce((sum, result) => sum + result.released, 0)).toBe(1);
    await expectBalances(fixture, {
      pending: 0,
      held: 0,
      available: fixture.netAmount,
    });
  });

  it("allows only one effective release between worker and Admin", async () => {
    const fixture = await createFixture();

    await Promise.allSettled([
      worker.processOnce(new Date()),
      walletService.releaseTransaction(fixture.admin.id, fixture.transaction.id),
    ]);

    const transaction = await prisma.sellerTransaction.findUniqueOrThrow({
      where: { id: fixture.transaction.id },
    });
    expect(transaction.status).toBe(SellerTransactionStatus.available);
    await expectBalances(fixture, {
      pending: 0,
      held: 0,
      available: fixture.netAmount,
    });
  });

  it("continues the batch when one transaction fails", async () => {
    const broken = await createFixture({
      availableAt: new Date(Date.now() - 120_000),
    });
    const healthy = await createFixture({
      availableAt: new Date(Date.now() - 60_000),
    });
    await prisma.sellerWallet.update({
      where: { id: broken.wallet.id },
      data: { pendingBalance: 0 },
    });

    const result = await worker.processOnce(new Date());

    expect(result.failed).toBe(1);
    expect(result.released).toBe(1);
    expect(
      (
        await prisma.sellerTransaction.findUniqueOrThrow({
          where: { id: broken.transaction.id },
        })
      ).status,
    ).toBe(SellerTransactionStatus.pending);
    await expectBalances(healthy, {
      pending: 0,
      held: 0,
      available: healthy.netAmount,
    });
  });

  it("releases an overdue legacy transaction", async () => {
    const fixture = await createFixture({
      availableAt: new Date("2020-01-01T00:00:00.000Z"),
    });

    const result = await worker.processOnce(new Date());

    expect(result.released).toBe(1);
    await expectBalances(fixture, {
      pending: 0,
      held: 0,
      available: fixture.netAmount,
    });
  });

  it("serializes a concurrent dispute hold with automatic release", async () => {
    const fixture = await createFixture();

    await Promise.all([
      walletService.autoReleaseTransaction(fixture.transaction.id, new Date()),
      prisma.$transaction(async (tx) => {
        await walletService.holdSaleTransactionForDispute(
          tx,
          fixture.orderItem.id,
        );
        await tx.dispute.create({
          data: {
            orderId: fixture.order.id,
            orderItemId: fixture.orderItem.id,
            productId: fixture.product.id,
            buyerId: fixture.buyer.id,
            sellerId: fixture.seller.id,
            reason: DisputeReason.other,
            description: "Concurrent release dispute",
            status: DisputeStatus.open,
          },
        });
      }),
    ]);

    const transaction = await prisma.sellerTransaction.findUniqueOrThrow({
      where: { id: fixture.transaction.id },
    });
    expect(transaction.status).toBe(SellerTransactionStatus.held);
    expect(transaction.releasedAt).toBeNull();
    await expectBalances(fixture, {
      pending: 0,
      held: fixture.netAmount,
      available: 0,
    });
  });

  it("preserves Admin hold and manual release behavior", async () => {
    const fixture = await createFixture();

    await walletService.holdTransaction(
      fixture.admin.id,
      fixture.transaction.id,
    );
    expect((await worker.processOnce(new Date())).eligible).toBe(0);
    await walletService.releaseTransaction(
      fixture.admin.id,
      fixture.transaction.id,
    );

    await expectBalances(fixture, {
      pending: 0,
      held: 0,
      available: fixture.netAmount,
    });
  });
});
