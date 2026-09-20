import { BadRequestException, ConflictException } from "@nestjs/common";
import {
  CouponRedemptionStatus,
  CouponType,
  MaintenanceMode,
  MaintenanceScope,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  RoleName,
  SellerStatus,
} from "@prisma/client";
import { AdminService } from "../../src/admin/admin.service";
import { CartService } from "../../src/cart/cart.service";
import { CouponsService } from "../../src/coupons/coupons.service";
import { OrdersService } from "../../src/orders/orders.service";
import {
  ORDER_NOT_PAYABLE_CODE,
  PaymentsService,
} from "../../src/payments/payments.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { RefundsService } from "../../src/refunds/refunds.service";
import { ProductsService } from "../../src/products/products.service";
import { SellerApprovalService } from "../../src/seller/seller-approval.service";
import { WalletService } from "../../src/wallet/wallet.service";

describe("Coupon checkout and payment lifecycle (MySQL integration)", () => {
  const prisma = new PrismaService();
  const mailService = {
    sendSellerSaleSuccessEmail: jest.fn().mockResolvedValue(undefined),
  };
  const adminNotificationService = {
    payoutRequested: jest.fn().mockResolvedValue({ status: "SKIPPED" }),
  };
  let nextProviderCode = 8_000_000_000_000;
  const payosService = {
    createPaymentLink: jest.fn(async (input: any) => ({
      orderCode: input.orderCode,
      checkoutUrl: `https://pay.test/${input.orderCode}`,
      qrCode: `qr-${input.orderCode}`,
      expiredAt: Math.floor(Date.now() / 1000) + 900,
      paymentLinkId: `link-${input.orderCode}`,
    })),
    verifyWebhook: jest.fn(async (body: any) => body.verifiedData),
    getPaymentLink: jest.fn(),
    cancelPaymentLink: jest.fn().mockResolvedValue({ status: "CANCELLED" }),
  };
  const couponsService = new CouponsService(prisma);
  const productsService = new ProductsService(prisma, couponsService);
  const cartService = new CartService(prisma, couponsService);
  const ordersService = new OrdersService(
    prisma,
    couponsService,
    new SellerApprovalService(prisma),
  );
  const walletService = new WalletService(
    prisma,
    mailService as any,
    adminNotificationService as any,
  );
  const refundsService = new RefundsService(prisma, walletService);
  const paymentsService = new PaymentsService(
    prisma,
    payosService as any,
    walletService,
    mailService as any,
    couponsService,
    refundsService,
  );
  const adminService = new AdminService(
    prisma,
    mailService as any,
    couponsService,
  );
  let fixtureSequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
    fixtureSequence = 0;
    nextProviderCode += 10_000;
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  async function resetDatabase() {
    await prisma.auditLog.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.maintenanceSetting.deleteMany();
    await prisma.sellerTransaction.deleteMany();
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

  async function createUser(roleName: RoleName = RoleName.user) {
    fixtureSequence += 1;
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName },
    });
    return prisma.user.create({
      data: {
        email: `${roleName}-${fixtureSequence}@integration.test`,
        username: `${roleName}-${fixtureSequence}`,
        fullName: `${roleName} ${fixtureSequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function createCatalog(price = 100_000) {
    const sellerUser = await createUser(RoleName.seller);
    const suffix = ++fixtureSequence;
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: `Integration Shop ${suffix}`,
        slug: `integration-shop-${suffix}`,
        status: SellerStatus.approved,
      },
    });
    const category = await prisma.category.create({
      data: {
        name: `Integration Category ${suffix}`,
        slug: `integration-category-${suffix}`,
      },
    });
    const product = await createProduct(
      { sellerId: seller.id, categoryId: category.id },
      price,
    );
    return { sellerUser, seller, category, product };
  }

  async function createProduct(
    owner: { sellerId: string; categoryId: string },
    price = 100_000,
  ) {
    const suffix = ++fixtureSequence;
    const product = await prisma.product.create({
      data: {
        sellerId: owner.sellerId,
        categoryId: owner.categoryId,
        title: `Integration Product ${suffix}`,
        slug: `integration-product-${suffix}`,
        description: "Integration product fixture",
        price,
        status: ProductStatus.approved,
        approvedAt: new Date(),
        publishedAt: new Date(),
      },
    });
    const source = await prisma.productFile.create({
      data: {
        productId: product.id,
        originalName: `integration-product-${suffix}.zip`,
        fileName: `integration-product-${suffix}.zip`,
        fileExt: '.zip',
        mimeType: 'application/zip',
        size: 1024,
        path: `products/${product.id}/versions/1.0.0/source.zip`,
        storageDriver: 'r2',
        bucket: 'files',
        storageKey: `products/${product.id}/versions/1.0.0/source.zip`,
        version: '1.0.0',
        changelog: 'Initial test release',
        isActive: true,
        publishedAt: new Date(),
      },
    });
    return prisma.product.update({
      where: { id: product.id },
      data: { currentProductFileId: source.id },
    });
  }

  async function createCoupon(
    productId: string,
    overrides: Partial<{
      code: string;
      type: CouponType;
      value: number;
      minOrderAmount: number | null;
      maxDiscount: number | null;
      usageLimit: number;
      perUserLimit: number;
      startsAt: Date | null;
      endsAt: Date | null;
      isActive: boolean;
      isPublic: boolean;
    }> = {},
  ) {
    const suffix = ++fixtureSequence;
    return prisma.coupon.create({
      data: {
        productId,
        code: overrides.code ?? `SAVE${suffix}`,
        type: overrides.type ?? CouponType.percent,
        value: overrides.value ?? 20,
        minOrderAmount: overrides.minOrderAmount,
        maxDiscount: overrides.maxDiscount,
        usageLimit: overrides.usageLimit ?? 10,
        perUserLimit: overrides.perUserLimit ?? 1,
        startsAt: overrides.startsAt,
        endsAt: overrides.endsAt,
        isActive: overrides.isActive ?? true,
        isPublic: overrides.isPublic ?? true,
      },
    });
  }

  async function addProductToCart(
    userId: string,
    productId: string,
    couponCode?: string,
  ) {
    let cart = await cartService.addItem(userId, { productId });
    const item = cart.items.find((entry) => entry.productId === productId)!;
    if (couponCode) {
      cart = await cartService.applyCoupon(userId, item.id, couponCode);
    }
    return cart;
  }

  async function prepareBuyer(productId: string, couponCode?: string) {
    const buyer = await createUser();
    const cart = await addProductToCart(buyer.id, productId, couponCode);
    return { buyer, cart };
  }

  async function createOrder(userId: string, key: string) {
    return ordersService.createFromCart(userId, { idempotencyKey: key });
  }

  it("reconciles a paid payOS link through the shared finalization path", async () => {
    const { product } = await createCatalog();
    const { buyer } = await prepareBuyer(product.id);
    const order = await createOrder(buyer.id, "reconcile-paid-order-0001");
    const productWithVersion = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
      select: { currentProductFileId: true },
    });
    expect(order.items[0].purchasedVersion?.id).toBe(
      productWithVersion.currentProductFileId,
    );
    const payment = await createPayosPayment(order.id, buyer.id);
    payosService.getPaymentLink.mockResolvedValueOnce({
      id: payment.paymentLinkId,
      orderCode: Number(payment.orderCode),
      amount: payment.amount,
      amountPaid: payment.amount,
      amountRemaining: 0,
      status: "PAID",
      transactions: [{ reference: "reconcile-reference" }],
    });

    const result = await paymentsService.reconcilePayosPayment(
      buyer.id,
      RoleName.user,
      order.id,
    );

    expect(result.status).toBe(OrderStatus.paid);
    expect(
      await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    ).toMatchObject({ status: PaymentStatus.success });
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(1);
  });

  it("does not finalize when the provider amount does not match", async () => {
    const { product } = await createCatalog();
    const { buyer } = await prepareBuyer(product.id);
    const order = await createOrder(buyer.id, "reconcile-mismatch-order-0001");
    const payment = await createPayosPayment(order.id, buyer.id);
    payosService.getPaymentLink.mockResolvedValueOnce({
      id: payment.paymentLinkId,
      orderCode: Number(payment.orderCode),
      amount: payment.amount + 1,
      amountPaid: payment.amount + 1,
      amountRemaining: 0,
      status: "PAID",
      transactions: [],
    });

    await expect(
      paymentsService.reconcilePayosPayment(buyer.id, RoleName.user, order.id),
    ).rejects.toThrow("không khớp");
    expect(
      await prisma.order.findUniqueOrThrow({ where: { id: order.id } }),
    ).toMatchObject({ status: OrderStatus.pending });
    expect(
      await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    ).toMatchObject({ status: PaymentStatus.pending });
  });

  it("holds an externally paid amount mismatch for review without allowing another payment", async () => {
    const { product } = await createCatalog();
    const { buyer } = await prepareBuyer(product.id);
    const order = await createOrder(
      buyer.id,
      "reconcile-paid-amount-mismatch-0001",
    );
    const payment = await createPayosPayment(order.id, buyer.id);
    payosService.getPaymentLink.mockResolvedValueOnce({
      id: payment.paymentLinkId,
      orderCode: Number(payment.orderCode),
      amount: payment.amount,
      amountPaid: payment.amount - 1,
      amountRemaining: 1,
      status: "PAID",
      transactions: [],
    });

    await expect(
      paymentsService.reconcilePayosPayment(buyer.id, RoleName.user, order.id),
    ).rejects.toThrow("không khớp");

    const storedPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(storedPayment).toMatchObject({
      status: PaymentStatus.pending,
      intentKey: `payos:${order.id}`,
      providerData: expect.objectContaining({
        status: "PAID",
        reconciliationState: "amount_mismatch",
      }),
    });
    await expect(
      paymentsService.getOrderPaymentStatus(
        buyer.id,
        RoleName.user,
        order.id,
      ),
    ).resolves.toMatchObject({
      status: OrderStatus.pending,
      paymentAction: "NONE",
      payment: {
        providerStatus: "PAID",
        requiresManualReview: true,
      },
    });
    await expect(
      paymentsService.createPayosPayment(buyer.id, { orderId: order.id }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: "PAYMENT_REVIEW_REQUIRED" }),
    });
    expect(
      await prisma.payment.count({ where: { orderId: order.id } }),
    ).toBe(1);
  });

  it("should reject seller self-purchases at cart and checkout boundaries", async () => {
    const { sellerUser, seller, product } = await createCatalog();

    await expect(
      cartService.addItem(sellerUser.id, { productId: product.id }),
    ).rejects.toThrow("Bạn không thể mua sản phẩm của chính mình.");

    // Simulate a stale/legacy cart written before the invariant was enforced.
    const cart = await prisma.cart.create({ data: { userId: sellerUser.id } });
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId: product.id, price: product.price },
    });

    await expect(
      ordersService.createFromCart(sellerUser.id, {
        idempotencyKey: "seller-self-purchase-order-0001",
      }),
    ).rejects.toThrow("Bạn không thể mua sản phẩm của chính mình.");
    expect(await prisma.order.count()).toBe(0);
    expect(seller.id).toBe(product.sellerId);
  });

  async function createPayosPayment(orderId: string, userId: string) {
    const response = await paymentsService.createPayosPayment(userId, {
      orderId,
    });
    if (!response.payment) throw new Error("Expected a payOS payment fixture");
    return response.payment;
  }

  function webhookBody(
    payment: { orderCode?: string | null; amount: number },
    code = "00",
  ) {
    const providerCode = Number(payment.orderCode ?? nextProviderCode++);
    return {
      data: { orderCode: providerCode },
      verifiedData: {
        orderCode: providerCode,
        amount: Math.round(payment.amount),
        code,
        desc: code === "00" ? "success" : "terminal failure",
        reference: `reference-${providerCode}`,
        paymentLinkId: `link-${providerCode}`,
      },
    };
  }

  async function expectCouponCounters(
    couponId: string,
    expected: { reserved: number; used: number },
  ) {
    const coupon = await prisma.coupon.findUniqueOrThrow({
      where: { id: couponId },
    });
    expect(coupon.reservedCount).toBe(expected.reserved);
    expect(coupon.usedCount).toBe(expected.used);
  }

  it("should reserve and consume a coupon once and credit the discounted seller amount", async () => {
    const catalog = await createCatalog();
    const coupon = await createCoupon(catalog.product.id, {
      value: 20,
      usageLimit: 1,
    });
    const { buyer, cart } = await prepareBuyer(catalog.product.id, coupon.code);

    expect(cart.items[0].discountAmount).toBe(20_000);
    expect(cart.total).toBe(80_000);

    const order = await createOrder(buyer.id, "normal-coupon-checkout-0001");
    expect(order.subtotal).toBe(100_000);
    expect(order.discountTotal).toBe(20_000);
    expect(order.total).toBe(80_000);
    expect(order.items[0]).toMatchObject({
      couponCode: coupon.code,
      discountAmount: 20_000,
      totalPrice: 80_000,
    });

    const reserved = await prisma.couponRedemption.findMany({
      where: { orderId: order.id },
    });
    expect(reserved).toHaveLength(1);
    expect(reserved[0].status).toBe(CouponRedemptionStatus.reserved);

    await paymentsService.payMock(buyer.id, {
      orderId: order.id,
      shouldSucceed: true,
    });

    const [redemption, usage, transaction, wallet, product] = await Promise.all(
      [
        prisma.couponRedemption.findUniqueOrThrow({
          where: { id: reserved[0].id },
        }),
        prisma.couponUserUsage.findUniqueOrThrow({
          where: { couponId_userId: { couponId: coupon.id, userId: buyer.id } },
        }),
        prisma.sellerTransaction.findFirstOrThrow({
          where: { orderId: order.id },
        }),
        prisma.sellerWallet.findUniqueOrThrow({
          where: { sellerId: catalog.seller.id },
        }),
        prisma.product.findUniqueOrThrow({ where: { id: catalog.product.id } }),
      ],
    );
    expect(redemption.status).toBe(CouponRedemptionStatus.consumed);
    expect(usage).toMatchObject({ reservedCount: 0, usedCount: 1 });
    expect(Number(transaction.grossAmount)).toBe(80_000);
    expect(Number(transaction.platformFee)).toBe(8_000);
    expect(Number(transaction.netAmount)).toBe(72_000);
    expect(Number(wallet.totalRevenue)).toBe(72_000);
    expect(Number(wallet.pendingBalance)).toBe(72_000);
    expect(product.salesCount).toBe(1);
    await expectCouponCounters(coupon.id, { reserved: 0, used: 1 });
  });

  it.each([
    { mode: MaintenanceMode.HARD, blockedScopes: [] },
    { mode: MaintenanceMode.READ_ONLY, blockedScopes: [] },
    {
      mode: MaintenanceMode.PARTIAL,
      blockedScopes: [MaintenanceScope.CHECKOUT],
    },
  ])(
    "should reconcile a payment created before $mode maintenance through a verified payOS webhook",
    async ({ mode, blockedScopes }) => {
      const catalog = await createCatalog();
      const { buyer } = await prepareBuyer(catalog.product.id);
      const order = await createOrder(
        buyer.id,
        "pre-maintenance-payment-order-0001",
      );
      const payment = await createPayosPayment(order.id, buyer.id);

      await prisma.maintenanceSetting.create({
        data: {
          key: "global",
          enabled: true,
          mode,
          message: "Integration maintenance",
          blockedScopes,
        },
      });

      await paymentsService.handlePayosWebhook(webhookBody(payment));

      const [updatedOrder, updatedPayment, sellerTransaction] =
        await Promise.all([
          prisma.order.findUniqueOrThrow({ where: { id: order.id } }),
          prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
          prisma.sellerTransaction.findFirstOrThrow({
            where: { orderId: order.id },
          }),
        ]);
      expect(updatedOrder.status).toBe(OrderStatus.paid);
      expect(updatedPayment.status).toBe(PaymentStatus.success);
      expect(sellerTransaction.orderId).toBe(order.id);
    },
  );

  it("should still reject an invalid payOS signature while maintenance is enabled", async () => {
    await prisma.maintenanceSetting.create({
      data: {
        key: "global",
        enabled: true,
        mode: MaintenanceMode.HARD,
      },
    });
    payosService.verifyWebhook.mockRejectedValueOnce(
      new BadRequestException("Invalid webhook signature"),
    );

    await expect(
      paymentsService.handlePayosWebhook({
        data: { orderCode: nextProviderCode++ },
        signature: "invalid",
      }),
    ).rejects.toThrow("Invalid webhook signature");
  });

  it("should preserve legacy percentage behavior when minimum and cap are null", async () => {
    const { product } = await createCatalog(1_000_000);
    const coupon = await createCoupon(product.id, {
      value: 20,
      minOrderAmount: null,
      maxDiscount: null,
    });
    const { buyer, cart } = await prepareBuyer(product.id, coupon.code);

    expect(cart.items[0].coupon).toMatchObject({
      minOrderAmount: null,
      maxDiscount: null,
    });
    expect(cart.items[0].discountAmount).toBe(200_000);
    expect(cart.total).toBe(800_000);

    const order = await createOrder(buyer.id, "uncapped-percentage-order-0001");
    expect(order.discountTotal).toBe(200_000);
    expect(order.total).toBe(800_000);
  });

  it("should apply a coupon when the product reaches its minimum amount", async () => {
    const { product } = await createCatalog(500_000);
    const coupon = await createCoupon(product.id, {
      value: 10,
      minOrderAmount: 300_000,
    });
    const { buyer, cart } = await prepareBuyer(product.id, coupon.code);

    expect(cart.items[0].discountAmount).toBe(50_000);
    const order = await createOrder(buyer.id, "minimum-satisfied-order-0001");
    expect(order).toMatchObject({ discountTotal: 50_000, total: 450_000 });
  });

  it("should reject a coupon below its minimum without creating an order or reservation", async () => {
    const { product } = await createCatalog(200_000);
    const coupon = await createCoupon(product.id, {
      value: 10,
      minOrderAmount: 300_000,
    });
    const buyer = await createUser();
    const cart = await cartService.addItem(buyer.id, { productId: product.id });

    await expect(
      cartService.applyCoupon(buyer.id, cart.items[0].id, coupon.code),
    ).rejects.toThrow("300.000");

    await prisma.cartItem.update({
      where: { id: cart.items[0].id },
      data: { couponId: coupon.id },
    });
    await expect(
      createOrder(buyer.id, "minimum-rejected-order-0001"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.orderItem.count()).toBe(0);
    expect(await prisma.couponRedemption.count()).toBe(0);
  });

  it("should keep the raw percentage discount when it is below the cap", async () => {
    const { product } = await createCatalog(500_000);
    const coupon = await createCoupon(product.id, {
      value: 10,
      maxDiscount: 100_000,
    });
    const { buyer, cart } = await prepareBuyer(product.id, coupon.code);

    expect(cart.items[0].discountAmount).toBe(50_000);
    const order = await createOrder(buyer.id, "below-cap-order-0001");
    expect(order).toMatchObject({ discountTotal: 50_000, total: 450_000 });
  });

  it("should cap a percentage discount in cart and the order snapshot", async () => {
    const { product } = await createCatalog(2_000_000);
    const coupon = await createCoupon(product.id, {
      value: 20,
      maxDiscount: 200_000,
    });
    const { buyer, cart } = await prepareBuyer(product.id, coupon.code);

    expect(cart.items[0].discountAmount).toBe(200_000);
    expect(cart.items[0].lineTotal).toBe(1_800_000);
    const order = await createOrder(buyer.id, "capped-percentage-order-0001");
    expect(order).toMatchObject({
      subtotal: 2_000_000,
      discountTotal: 200_000,
      total: 1_800_000,
    });
    expect(order.items[0]).toMatchObject({
      couponCode: coupon.code,
      couponType: CouponType.percent,
      couponValue: 20,
      discountAmount: 200_000,
      totalPrice: 1_800_000,
    });
  });

  it("should keep fixed discounts unchanged and reject a fixed coupon cap", async () => {
    const { product } = await createCatalog(500_000);
    const coupon = await createCoupon(product.id, {
      type: CouponType.fixed,
      value: 100_000,
    });
    const { buyer, cart } = await prepareBuyer(product.id, coupon.code);

    expect(cart.items[0].discountAmount).toBe(100_000);
    const order = await createOrder(buyer.id, "fixed-coupon-order-0001");
    expect(order).toMatchObject({ discountTotal: 100_000, total: 400_000 });
    expect(() =>
      couponsService.prepareCouponData(
        {
          code: "INVALIDCAP",
          type: CouponType.fixed,
          value: 100_000,
          maxDiscount: 50_000,
          usageLimit: 10,
        },
        500_000,
      ),
    ).toThrow("chỉ áp dụng");
  });

  it("should revalidate the minimum and recalculate after the product price changes", async () => {
    const { product } = await createCatalog(1_000_000);
    const coupon = await createCoupon(product.id, {
      value: 20,
      minOrderAmount: 300_000,
      maxDiscount: 200_000,
    });
    const { buyer, cart } = await prepareBuyer(product.id, coupon.code);
    expect(cart.items[0].discountAmount).toBe(200_000);

    await prisma.product.update({
      where: { id: product.id },
      data: { price: 250_000 },
    });
    await expect(
      createOrder(buyer.id, "changed-price-rejected-order-0001"),
    ).rejects.toThrow("300.000");
    expect(await prisma.order.count()).toBe(0);

    await prisma.product.update({
      where: { id: product.id },
      data: { price: 500_000 },
    });
    const order = await createOrder(
      buyer.id,
      "changed-price-recalculated-order-0002",
    );
    expect(order).toMatchObject({
      subtotal: 500_000,
      discountTotal: 100_000,
      total: 400_000,
    });
  });

  it("should propagate the capped total through payOS and the seller wallet", async () => {
    const catalog = await createCatalog(2_000_000);
    const coupon = await createCoupon(catalog.product.id, {
      value: 20,
      maxDiscount: 200_000,
    });
    const { buyer } = await prepareBuyer(catalog.product.id, coupon.code);
    const order = await createOrder(buyer.id, "capped-wallet-order-0001");
    const payment = await createPayosPayment(order.id, buyer.id);

    expect(payment.amount).toBe(1_800_000);
    expect(payosService.createPaymentLink).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: order.id,
        amount: 1_800_000,
        items: [expect.objectContaining({ price: 1_800_000 })],
      }),
    );

    await paymentsService.handlePayosWebhook(webhookBody(payment));
    const [transaction, wallet] = await Promise.all([
      prisma.sellerTransaction.findFirstOrThrow({
        where: { orderId: order.id },
      }),
      prisma.sellerWallet.findUniqueOrThrow({
        where: { sellerId: catalog.seller.id },
      }),
    ]);
    expect(Number(transaction.grossAmount)).toBe(1_800_000);
    expect(Number(transaction.platformFee)).toBe(180_000);
    expect(Number(transaction.netAmount)).toBe(1_620_000);
    expect(Number(wallet.totalRevenue)).toBe(1_620_000);
  });

  it("should not keep a transaction open while PayOS link creation is slow", async () => {
    const { product } = await createCatalog();
    const { buyer } = await prepareBuyer(product.id);
    const order = await createOrder(buyer.id, "slow-payos-outside-tx-0001");
    payosService.createPaymentLink.mockImplementationOnce(
      async (input: any) => {
        await new Promise((resolve) => setTimeout(resolve, 6_000));
        return {
          orderCode: input.orderCode,
          checkoutUrl: `https://pay.test/${input.orderCode}`,
          qrCode: `qr-${input.orderCode}`,
          expiredAt: Math.floor(Date.now() / 1000) + 900,
          paymentLinkId: `link-${input.orderCode}`,
        };
      },
    );

    const startedAt = Date.now();
    const result = await paymentsService.createPayosPayment(buyer.id, {
      orderId: order.id,
    });

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(5_000);
    expect(result.payment?.checkoutUrl).toContain("https://pay.test/");
    expect(
      await prisma.payment.count({
        where: { orderId: order.id, status: PaymentStatus.pending },
      }),
    ).toBe(1);
  });

  it("should commit payment and seller ledger without waiting for slow SMTP", async () => {
    const { product } = await createCatalog();
    const { buyer } = await prepareBuyer(product.id);
    const order = await createOrder(buyer.id, "slow-smtp-after-commit-0001");
    mailService.sendSellerSaleSuccessEmail.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 6_000));
    });

    const startedAt = Date.now();
    await paymentsService.payMock(buyer.id, {
      orderId: order.id,
      shouldSucceed: true,
    });

    expect(Date.now() - startedAt).toBeLessThan(5_000);
    expect(
      await prisma.order.findUniqueOrThrow({ where: { id: order.id } }),
    ).toMatchObject({ status: OrderStatus.paid });
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(1);
  });

  it("should persist seller minimum/cap fields and support clearing them on update", async () => {
    const { sellerUser, product } = await createCatalog(1_000_000);
    const created = await couponsService.createSellerCoupon(
      sellerUser.id,
      product.id,
      {
        code: "SELLER20",
        type: CouponType.percent,
        value: 20,
        minOrderAmount: 300_000,
        maxDiscount: 200_000,
        usageLimit: 10,
      },
    );
    expect(created).toMatchObject({
      minOrderAmount: 300_000,
      maxDiscount: 200_000,
    });

    const updated = await couponsService.updateSellerCoupon(
      sellerUser.id,
      product.id,
      created.id,
      { minOrderAmount: null, maxDiscount: null },
    );
    expect(updated).toMatchObject({
      minOrderAmount: null,
      maxDiscount: null,
    });
  });

  it("should include an eligible public coupon in the public product payload", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { isPublic: true });

    const detail = await productsService.findBySlug(product.slug);

    expect(detail.coupons).toEqual([
      expect.objectContaining({ id: coupon.id, code: coupon.code }),
    ]);
  });

  it("should keep a private coupon code out of the public product payload", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      code: "HIDDEN20",
      isPublic: false,
    });

    const detail = await productsService.findBySlug(product.slug);

    expect(detail.coupons).toEqual([]);
    expect(JSON.stringify(detail)).not.toContain(coupon.code);
  });

  it("should apply and consume a private coupon when the buyer knows its exact code", async () => {
    const catalog = await createCatalog();
    const coupon = await createCoupon(catalog.product.id, {
      code: "SECRET20",
      isPublic: false,
    });
    const buyer = await createUser();
    const cart = await addProductToCart(
      buyer.id,
      catalog.product.id,
      " secret20 ",
    );

    expect(cart.items[0].coupon).toMatchObject({
      id: coupon.id,
      code: coupon.code,
      isPublic: false,
    });
    const order = await createOrder(buyer.id, "private-lifecycle-order-0001");
    expect(order.items[0]).toMatchObject({
      couponCode: coupon.code,
      discountAmount: 20_000,
    });

    await paymentsService.payMock(buyer.id, {
      orderId: order.id,
      shouldSucceed: true,
    });
    const redemption = await prisma.couponRedemption.findFirstOrThrow({
      where: { orderId: order.id },
    });
    expect(redemption.status).toBe(CouponRedemptionStatus.consumed);
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(1);
  });

  it("should reject a private coupon on a different product without revealing it exists", async () => {
    const catalog = await createCatalog();
    const secondProduct = await createProduct(
      { sellerId: catalog.seller.id, categoryId: catalog.category.id },
      50_000,
    );
    const coupon = await createCoupon(catalog.product.id, {
      code: "PRIVATEA",
      isPublic: false,
    });
    const buyer = await createUser();
    const cart = await cartService.addItem(buyer.id, {
      productId: secondProduct.id,
    });

    await expect(
      cartService.applyCoupon(buyer.id, cart.items[0].id, coupon.code),
    ).rejects.toThrow(
      "Mã giảm giá không hợp lệ hoặc không thể áp dụng cho sản phẩm này.",
    );
  });

  it("should hide and reject a disabled private coupon", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      isPublic: false,
      isActive: false,
    });
    const buyer = await createUser();
    const cart = await cartService.addItem(buyer.id, { productId: product.id });

    expect((await productsService.findBySlug(product.slug)).coupons).toEqual(
      [],
    );
    await expect(
      cartService.applyCoupon(buyer.id, cart.items[0].id, coupon.code),
    ).rejects.toThrow("tạm dừng");
  });

  it("should not advertise or apply a disabled public coupon", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      isPublic: true,
      isActive: false,
    });
    const buyer = await createUser();
    const cart = await cartService.addItem(buyer.id, { productId: product.id });

    expect((await productsService.findBySlug(product.slug)).coupons).toEqual(
      [],
    );
    await expect(
      cartService.applyCoupon(buyer.id, cart.items[0].id, coupon.code),
    ).rejects.toThrow("tạm dừng");
  });

  it("should hide a coupon changed from public to private while keeping exact-code apply", async () => {
    const { sellerUser, product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      code: "TOPRIVATE",
      isPublic: true,
    });
    expect(
      (await productsService.findBySlug(product.slug)).coupons.map(
        (item: any) => item.code,
      ),
    ).toContain(coupon.code);

    await couponsService.updateSellerCoupon(
      sellerUser.id,
      product.id,
      coupon.id,
      { isPublic: false },
    );

    expect((await productsService.findBySlug(product.slug)).coupons).toEqual(
      [],
    );
    await expect(prepareBuyer(product.id, coupon.code)).resolves.toMatchObject({
      cart: { items: [expect.objectContaining({ discountAmount: 20_000 })] },
    });
  });

  it("should advertise an eligible coupon changed from private to public", async () => {
    const { sellerUser, product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      code: "TOPUBLIC",
      isPublic: false,
    });
    expect((await productsService.findBySlug(product.slug)).coupons).toEqual(
      [],
    );

    await couponsService.updateSellerCoupon(
      sellerUser.id,
      product.id,
      coupon.id,
      { isPublic: true },
    );

    expect(
      (await productsService.findBySlug(product.slug)).coupons.map(
        (item: any) => item.code,
      ),
    ).toContain(coupon.code);
  });

  it("should persist false visibility and preserve it in product creation data", async () => {
    const { sellerUser, product } = await createCatalog();
    const created = await couponsService.createSellerCoupon(
      sellerUser.id,
      product.id,
      {
        code: "hiddencreate",
        type: CouponType.percent,
        value: 20,
        usageLimit: 10,
        isPublic: false,
      },
    );
    const stored = await prisma.coupon.findUniqueOrThrow({
      where: { id: created.id },
    });
    const initialCoupon = couponsService.prepareCouponData(
      {
        code: "initialprivate",
        type: CouponType.percent,
        value: 10,
        usageLimit: 10,
        isPublic: false,
      },
      100_000,
    );
    const sellerCoupons = await couponsService.listSellerCoupons(
      sellerUser.id,
      product.id,
    );

    expect(created).toMatchObject({ code: "HIDDENCREATE", isPublic: false });
    expect(stored.isPublic).toBe(false);
    expect(initialCoupon.isPublic).toBe(false);
    expect(sellerCoupons).toEqual([
      expect.objectContaining({ id: created.id, isPublic: false }),
    ]);
  });

  it("should enforce normal usage limits for a private coupon", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      isPublic: false,
      usageLimit: 1,
    });
    const first = await prepareBuyer(product.id, coupon.code);
    const firstOrder = await createOrder(
      first.buyer.id,
      "private-limit-first-order-0001",
    );
    await paymentsService.payMock(first.buyer.id, {
      orderId: firstOrder.id,
      shouldSucceed: true,
    });

    await expect(prepareBuyer(product.id, coupon.code)).rejects.toThrow(
      "hết lượt",
    );
  });

  it("should reject global usage beyond the consumed coupon limit", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { usageLimit: 1 });
    const first = await prepareBuyer(product.id, coupon.code);
    const second = await prepareBuyer(product.id, coupon.code);
    const firstOrder = await createOrder(
      first.buyer.id,
      "global-limit-first-0001",
    );
    await paymentsService.payMock(first.buyer.id, {
      orderId: firstOrder.id,
      shouldSucceed: true,
    });

    await expect(
      createOrder(second.buyer.id, "global-limit-second-0002"),
    ).rejects.toThrow();
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.couponRedemption.count()).toBe(1);
    await expectCouponCounters(coupon.id, { reserved: 0, used: 1 });
  });

  it("should enforce per-user usage while keeping other users independent", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      usageLimit: 100,
      perUserLimit: 1,
    });
    const first = await prepareBuyer(product.id, coupon.code);
    const firstOrder = await createOrder(
      first.buyer.id,
      "per-user-first-order-0001",
    );
    await paymentsService.payMock(first.buyer.id, {
      orderId: firstOrder.id,
      shouldSucceed: true,
    });

    await expect(
      addProductToCart(first.buyer.id, product.id, coupon.code),
    ).rejects.toThrow();

    const second = await prepareBuyer(product.id, coupon.code);
    const secondOrder = await createOrder(
      second.buyer.id,
      "per-user-second-user-0002",
    );
    await expect(
      prisma.order.findUniqueOrThrow({
        where: { id: secondOrder.id },
        select: { userId: true },
      }),
    ).resolves.toEqual({ userId: second.buyer.id });

    const usages = await prisma.couponUserUsage.findMany({
      where: { couponId: coupon.id },
      orderBy: { userId: "asc" },
    });
    expect(usages).toHaveLength(2);
    expect(
      usages.find((usage) => usage.userId === first.buyer.id),
    ).toMatchObject({
      usedCount: 1,
      reservedCount: 0,
    });
    expect(
      usages.find((usage) => usage.userId === second.buyer.id),
    ).toMatchObject({
      usedCount: 0,
      reservedCount: 1,
    });
  });

  it("should allow only one reservation when two users compete for the final usage", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { usageLimit: 1 });
    const first = await prepareBuyer(product.id, coupon.code);
    const second = await prepareBuyer(product.id, coupon.code);

    const results = await Promise.allSettled([
      createOrder(first.buyer.id, "concurrent-global-first-0001"),
      createOrder(second.buyer.id, "concurrent-global-second-0002"),
    ]);

    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.orderItem.count()).toBe(1);
    expect(await prisma.couponRedemption.count()).toBe(1);
    await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
  });

  it("should allow only one reservation for concurrent checkout attempts by the same user", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      usageLimit: 10,
      perUserLimit: 1,
    });
    const { buyer } = await prepareBuyer(product.id, coupon.code);

    const results = await Promise.allSettled([
      createOrder(buyer.id, "concurrent-user-first-0001"),
      createOrder(buyer.id, "concurrent-user-second-0002"),
    ]);

    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);
    expect(await prisma.order.count({ where: { userId: buyer.id } })).toBe(1);
    expect(
      await prisma.couponRedemption.count({ where: { userId: buyer.id } }),
    ).toBe(1);
    const usage = await prisma.couponUserUsage.findUniqueOrThrow({
      where: { couponId_userId: { couponId: coupon.id, userId: buyer.id } },
    });
    expect(usage).toMatchObject({ reservedCount: 1, usedCount: 0 });
  });

  it("should reuse one order and reservation for sequential duplicate checkout", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id);
    const { buyer } = await prepareBuyer(product.id, coupon.code);
    const key = "sequential-idempotency-key-0001";

    const first = await createOrder(buyer.id, key);
    const second = await createOrder(buyer.id, key);

    expect(second.id).toBe(first.id);
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.orderItem.count()).toBe(1);
    expect(await prisma.couponRedemption.count()).toBe(1);
  });

  it("should resolve concurrent duplicate checkout to the same persisted order", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id);
    const { buyer } = await prepareBuyer(product.id, coupon.code);
    const key = "concurrent-idempotency-key-0001";

    const [first, second] = await Promise.all([
      createOrder(buyer.id, key),
      createOrder(buyer.id, key),
    ]);

    expect(second.id).toBe(first.id);
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.orderItem.count()).toBe(1);
    expect(await prisma.couponRedemption.count()).toBe(1);
  });

  it("should return the original order for the same key after cart changes and allow a new key", async () => {
    const catalog = await createCatalog();
    const secondProduct = await createProduct(
      { sellerId: catalog.seller.id, categoryId: catalog.category.id },
      50_000,
    );
    const coupon = await createCoupon(catalog.product.id);
    const { buyer, cart } = await prepareBuyer(catalog.product.id, coupon.code);
    const key = "cart-change-original-key-0001";
    const original = await createOrder(buyer.id, key);

    await cartService.removeItem(buyer.id, cart.items[0].id);
    await addProductToCart(buyer.id, secondProduct.id);
    const retried = await createOrder(buyer.id, key);
    const newOrder = await createOrder(buyer.id, "cart-change-new-key-0002");

    expect(retried.id).toBe(original.id);
    expect(retried.items[0].productId).toBe(catalog.product.id);
    expect(newOrder.id).not.toBe(original.id);
    expect(newOrder.items[0].productId).toBe(secondProduct.id);
    expect(await prisma.order.count()).toBe(2);
  });

  it("should preserve a cancelled order and create a fresh payable order with a new checkout key", async () => {
    const catalog = await createCatalog(100_000);
    const coupon = await createCoupon(catalog.product.id, {
      type: CouponType.fixed,
      value: 10_000,
      usageLimit: 1,
    });
    const { buyer } = await prepareBuyer(catalog.product.id, coupon.code);
    const oldKey = "cancelled-checkout-attempt-key-0001";
    const newKey = "cancelled-checkout-attempt-key-0002";

    const oldOrder = await createOrder(buyer.id, oldKey);
    const oldPayment = await createPayosPayment(oldOrder.id, buyer.id);
    await paymentsService.cancelOrder(buyer.id, oldOrder.id);

    const sameAttempt = await createOrder(buyer.id, oldKey);
    expect(sameAttempt.id).toBe(oldOrder.id);
    expect(sameAttempt.status).toBe(OrderStatus.cancelled);
    await expect(
      paymentsService.createPayosPayment(buyer.id, { orderId: oldOrder.id }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: ORDER_NOT_PAYABLE_CODE }),
    });

    await prisma.product.update({
      where: { id: catalog.product.id },
      data: { price: 120_000 },
    });
    const newOrder = await createOrder(buyer.id, newKey);
    const newPayment = await createPayosPayment(newOrder.id, buyer.id);

    expect(newOrder.id).not.toBe(oldOrder.id);
    expect(newOrder.status).toBe(OrderStatus.pending);
    expect(Number(newOrder.subtotal)).toBe(120_000);
    expect(Number(newOrder.total)).toBe(110_000);
    expect(newPayment.id).not.toBe(oldPayment.id);
    expect(newPayment.orderId).toBe(newOrder.id);
    expect(newPayment.checkoutUrl).not.toBe(oldPayment.checkoutUrl);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: oldOrder.id } }))
        .status,
    ).toBe(OrderStatus.cancelled);
    expect(
      await prisma.couponRedemption.findMany({
        where: { userId: buyer.id, couponId: coupon.id },
        orderBy: { createdAt: "asc" },
        select: { orderId: true, status: true },
      }),
    ).toEqual([
      { orderId: oldOrder.id, status: CouponRedemptionStatus.released },
      { orderId: newOrder.id, status: CouponRedemptionStatus.reserved },
    ]);
    await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
  });

  it("should revalidate product availability after a cancelled checkout", async () => {
    const { product } = await createCatalog();
    const { buyer } = await prepareBuyer(product.id);
    const oldOrder = await createOrder(
      buyer.id,
      "unavailable-cancelled-attempt-0001",
    );
    await paymentsService.cancelOrder(buyer.id, oldOrder.id);
    await prisma.product.update({
      where: { id: product.id },
      data: { status: ProductStatus.hidden },
    });

    await expect(
      createOrder(buyer.id, "unavailable-cancelled-attempt-0002"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await prisma.order.count({ where: { userId: buyer.id } })).toBe(1);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: oldOrder.id } }))
        .status,
    ).toBe(OrderStatus.cancelled);
  });

  it("should cancel a PayOS link created concurrently after its order becomes non-payable", async () => {
    const { product } = await createCatalog();
    const { buyer } = await prepareBuyer(product.id);
    const order = await createOrder(
      buyer.id,
      "cancel-create-payment-race-key-0001",
    );
    type ProviderResult = {
      orderCode: number;
      checkoutUrl: string;
      qrCode: string;
      expiredAt: number;
      paymentLinkId: string;
    };
    let releaseProvider!: (value: ProviderResult) => void;
    const providerResult = new Promise<ProviderResult>((resolve) => {
      releaseProvider = resolve;
    });
    payosService.createPaymentLink.mockImplementationOnce(
      async () => providerResult,
    );

    const creating = paymentsService.createPayosPayment(buyer.id, {
      orderId: order.id,
    });
    while (payosService.createPaymentLink.mock.calls.length === 0) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    await paymentsService.cancelOrder(buyer.id, order.id);
    releaseProvider({
      orderCode: 8_100_000_000_001,
      checkoutUrl: "https://pay.test/raced-link",
      qrCode: "qr-raced-link",
      expiredAt: Math.floor(Date.now() / 1000) + 900,
      paymentLinkId: "raced-link",
    });

    await expect(creating).rejects.toMatchObject({
      response: expect.objectContaining({ code: ORDER_NOT_PAYABLE_CODE }),
    });
    const storedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    const storedPayment = await prisma.payment.findFirstOrThrow({
      where: { orderId: order.id },
    });
    expect(storedOrder.status).toBe(OrderStatus.cancelled);
    expect(storedPayment.status).toBe(PaymentStatus.cancelled);
    expect(storedPayment.checkoutUrl).toBeNull();
    expect(payosService.cancelPaymentLink).toHaveBeenCalledWith(
      "raced-link",
      "Đơn hàng không còn đủ điều kiện thanh toán",
    );
  });

  it("should consume coupon and credit wallet exactly once across concurrent paid webhook retries", async () => {
    const catalog = await createCatalog();
    const coupon = await createCoupon(catalog.product.id, { usageLimit: 1 });
    const { buyer } = await prepareBuyer(catalog.product.id, coupon.code);
    const order = await createOrder(buyer.id, "duplicate-webhook-order-0001");
    const payment = await createPayosPayment(order.id, buyer.id);
    const body = webhookBody(payment);

    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        paymentsService.handlePayosWebhook(body),
      ),
    );
    expect(attempts.every((attempt) => attempt.status === "fulfilled")).toBe(
      true,
    );

    const [storedOrder, storedPayment, redemption, wallet, product] =
      await Promise.all([
        prisma.order.findUniqueOrThrow({ where: { id: order.id } }),
        prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
        prisma.couponRedemption.findFirstOrThrow({
          where: { orderId: order.id },
        }),
        prisma.sellerWallet.findUniqueOrThrow({
          where: { sellerId: catalog.seller.id },
        }),
        prisma.product.findUniqueOrThrow({ where: { id: catalog.product.id } }),
      ]);
    expect(storedOrder.status).toBe(OrderStatus.paid);
    expect(storedPayment.status).toBe(PaymentStatus.success);
    expect(redemption.status).toBe(CouponRedemptionStatus.consumed);
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(1);
    expect(Number(wallet.totalRevenue)).toBe(72_000);
    expect(product.salesCount).toBe(1);
    await expectCouponCounters(coupon.id, { reserved: 0, used: 1 });
  });

  it("should release a reserved coupon after terminal payment failure and allow reuse", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { usageLimit: 1 });
    const first = await prepareBuyer(product.id, coupon.code);
    const second = await prepareBuyer(product.id, coupon.code);
    const firstOrder = await createOrder(
      first.buyer.id,
      "failed-payment-first-0001",
    );
    const payment = await createPayosPayment(firstOrder.id, first.buyer.id);

    await expect(
      createOrder(second.buyer.id, "failed-payment-second-0002"),
    ).rejects.toThrow();
    await paymentsService.handlePayosWebhook(webhookBody(payment, "01"));

    const released = await prisma.couponRedemption.findFirstOrThrow({
      where: { orderId: firstOrder.id },
    });
    expect(released.status).toBe(CouponRedemptionStatus.released);
    await expectCouponCounters(coupon.id, { reserved: 0, used: 0 });
    await expect(
      createOrder(second.buyer.id, "failed-payment-second-0002"),
    ).resolves.toBeDefined();
    await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
  });

  it("should expire stale reservations and return capacity to another buyer", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { usageLimit: 1 });
    const first = await prepareBuyer(product.id, coupon.code);
    const second = await prepareBuyer(product.id, coupon.code);
    const firstOrder = await createOrder(
      first.buyer.id,
      "expiry-first-order-0001",
    );
    await prisma.couponRedemption.updateMany({
      where: { orderId: firstOrder.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    expect(await couponsService.expireReservations()).toBe(1);

    const expired = await prisma.couponRedemption.findFirstOrThrow({
      where: { orderId: firstOrder.id },
    });
    const cancelledOrder = await prisma.order.findUniqueOrThrow({
      where: { id: firstOrder.id },
    });
    expect(expired.status).toBe(CouponRedemptionStatus.expired);
    expect(cancelledOrder.status).toBe(OrderStatus.cancelled);
    await expect(
      createOrder(second.buyer.id, "expiry-second-order-0002"),
    ).resolves.toBeDefined();
    await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
  });

  it("should reconcile a reservation that expires after global cleanup but before checkout validation", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, {
      usageLimit: 1,
      perUserLimit: 1,
    });
    const first = await prepareBuyer(product.id, coupon.code);
    const second = await prepareBuyer(product.id, coupon.code);
    const firstOrder = await createOrder(
      first.buyer.id,
      "stale-window-first-order-0001",
    );
    const originalCleanup =
      couponsService.expireReservations.bind(couponsService);
    const cleanupSpy = jest
      .spyOn(couponsService, "expireReservations")
      .mockImplementationOnce(async () => {
        const expiredCount = await originalCleanup();
        await prisma.couponRedemption.updateMany({
          where: { orderId: firstOrder.id },
          data: { expiresAt: new Date(Date.now() - 1_000) },
        });
        return expiredCount;
      });

    try {
      const secondOrder = await createOrder(
        second.buyer.id,
        "stale-window-second-order-0002",
      );
      const [firstRedemption, secondRedemption, storedFirstOrder] =
        await Promise.all([
          prisma.couponRedemption.findFirstOrThrow({
            where: { orderId: firstOrder.id },
          }),
          prisma.couponRedemption.findFirstOrThrow({
            where: { orderId: secondOrder.id },
          }),
          prisma.order.findUniqueOrThrow({ where: { id: firstOrder.id } }),
        ]);
      expect(firstRedemption.status).toBe(CouponRedemptionStatus.expired);
      expect(secondRedemption.status).toBe(CouponRedemptionStatus.reserved);
      expect(storedFirstOrder.status).toBe(OrderStatus.cancelled);
      await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
    } finally {
      cleanupSpy.mockRestore();
    }
  });

  it("should expire a reservation batch with set-based counter updates", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { usageLimit: 25 });
    const orderIds: string[] = [];

    for (let index = 0; index < 20; index += 1) {
      const { buyer } = await prepareBuyer(product.id, coupon.code);
      const order = await createOrder(
        buyer.id,
        `expiry-batch-order-${String(index).padStart(4, "0")}`,
      );
      orderIds.push(order.id);
    }
    await prisma.couponRedemption.updateMany({
      where: { orderId: { in: orderIds } },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    const startedAt = Date.now();
    await expect(couponsService.expireReservations()).resolves.toBe(20);
    expect(Date.now() - startedAt).toBeLessThan(5_000);
    expect(
      await prisma.couponRedemption.count({
        where: {
          orderId: { in: orderIds },
          status: CouponRedemptionStatus.expired,
        },
      }),
    ).toBe(20);
    expect(
      await prisma.order.count({
        where: { id: { in: orderIds }, status: OrderStatus.cancelled },
      }),
    ).toBe(20);
    await expectCouponCounters(coupon.id, { reserved: 0, used: 0 });
  });

  it("should reject normal consumption of an expired reservation", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id);
    const { buyer } = await prepareBuyer(product.id, coupon.code);
    const order = await createOrder(buyer.id, "expired-consume-order-0001");
    await prisma.couponRedemption.updateMany({
      where: { orderId: order.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    await expect(
      prisma.$transaction((tx) =>
        couponsService.consumeOrderRedemptions(tx, order.id),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const redemption = await prisma.couponRedemption.findFirstOrThrow({
      where: { orderId: order.id },
    });
    expect(redemption.status).toBe(CouponRedemptionStatus.reserved);
    await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
  });

  it("should reconcile a late verified webhook without recalculating the historical order", async () => {
    const catalog = await createCatalog();
    const coupon = await createCoupon(catalog.product.id, { usageLimit: 1 });
    const first = await prepareBuyer(catalog.product.id, coupon.code);
    const second = await prepareBuyer(catalog.product.id, coupon.code);
    const firstOrder = await createOrder(
      first.buyer.id,
      "late-webhook-first-0001",
    );
    const payment = await createPayosPayment(firstOrder.id, first.buyer.id);
    await prisma.couponRedemption.updateMany({
      where: { orderId: firstOrder.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await couponsService.expireReservations();
    await createOrder(second.buyer.id, "late-webhook-second-0002");

    const body = webhookBody(payment);
    await paymentsService.handlePayosWebhook(body);
    await paymentsService.handlePayosWebhook(body);

    const [paidOrder, lateRedemption] = await Promise.all([
      prisma.order.findUniqueOrThrow({ where: { id: firstOrder.id } }),
      prisma.couponRedemption.findFirstOrThrow({
        where: { orderId: firstOrder.id },
      }),
    ]);
    expect(paidOrder.status).toBe(OrderStatus.paid);
    expect(Number(paidOrder.subtotal)).toBe(100_000);
    expect(Number(paidOrder.discountTotal)).toBe(20_000);
    expect(Number(paidOrder.total)).toBe(80_000);
    expect(lateRedemption.status).toBe(CouponRedemptionStatus.expired);
    expect(
      await prisma.sellerTransaction.count({
        where: { orderId: firstOrder.id },
      }),
    ).toBe(1);
    expect(
      (
        await prisma.product.findUniqueOrThrow({
          where: { id: catalog.product.id },
        })
      ).salesCount,
    ).toBe(1);
    await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
  });

  it("should manually approve an order once without duplicate coupon or wallet effects", async () => {
    const catalog = await createCatalog();
    const coupon = await createCoupon(catalog.product.id);
    const admin = await createUser(RoleName.admin);
    const { buyer } = await prepareBuyer(catalog.product.id, coupon.code);
    const order = await createOrder(buyer.id, "manual-approval-order-0001");

    await adminService.manualApproveOrder(admin.id, order.id, {
      note: "Verified in integration test",
    });
    await expect(
      adminService.manualApproveOrder(admin.id, order.id, {}),
    ).rejects.toBeInstanceOf(BadRequestException);

    const [storedOrder, redemption, wallet] = await Promise.all([
      prisma.order.findUniqueOrThrow({ where: { id: order.id } }),
      prisma.couponRedemption.findFirstOrThrow({
        where: { orderId: order.id },
      }),
      prisma.sellerWallet.findUniqueOrThrow({
        where: { sellerId: catalog.seller.id },
      }),
    ]);
    expect(storedOrder.status).toBe(OrderStatus.paid);
    expect(redemption.status).toBe(CouponRedemptionStatus.consumed);
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(1);
    expect(Number(wallet.totalRevenue)).toBe(72_000);
    await expectCouponCounters(coupon.id, { reserved: 0, used: 1 });
    await new Promise((resolve) => setImmediate(resolve));
  });

  it("should make mock payment success idempotent through a deterministic duplicate rejection", async () => {
    const catalog = await createCatalog();
    const coupon = await createCoupon(catalog.product.id);
    const { buyer } = await prepareBuyer(catalog.product.id, coupon.code);
    const order = await createOrder(buyer.id, "mock-payment-order-0001");

    await paymentsService.payMock(buyer.id, {
      orderId: order.id,
      shouldSucceed: true,
    });
    await expect(
      paymentsService.payMock(buyer.id, {
        orderId: order.id,
        shouldSucceed: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(await prisma.payment.count({ where: { orderId: order.id } })).toBe(
      1,
    );
    expect(
      await prisma.couponRedemption.count({ where: { orderId: order.id } }),
    ).toBe(1);
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(1);
    await expectCouponCounters(coupon.id, { reserved: 0, used: 1 });
  });

  it("should snapshot and consume independent per-product coupons in one order", async () => {
    const catalog = await createCatalog();
    const secondProduct = await createProduct(
      { sellerId: catalog.seller.id, categoryId: catalog.category.id },
      50_000,
    );
    const firstCoupon = await createCoupon(catalog.product.id, {
      type: CouponType.percent,
      value: 20,
    });
    const secondCoupon = await createCoupon(secondProduct.id, {
      type: CouponType.fixed,
      value: 5_000,
    });
    const buyer = await createUser();
    await addProductToCart(buyer.id, catalog.product.id, firstCoupon.code);
    await addProductToCart(buyer.id, secondProduct.id, secondCoupon.code);

    const order = await createOrder(buyer.id, "multiple-coupon-order-0001");
    expect(order).toMatchObject({
      subtotal: 150_000,
      discountTotal: 25_000,
      total: 125_000,
    });
    expect(
      order.items
        .map((item: any) => item.discountAmount)
        .sort((left: number, right: number) => left - right),
    ).toEqual([5_000, 20_000]);
    expect(
      await prisma.couponRedemption.count({ where: { orderId: order.id } }),
    ).toBe(2);

    await paymentsService.payMock(buyer.id, {
      orderId: order.id,
      shouldSucceed: true,
    });
    expect(
      await prisma.couponRedemption.count({
        where: { orderId: order.id, status: CouponRedemptionStatus.consumed },
      }),
    ).toBe(2);
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(2);
    const wallet = await prisma.sellerWallet.findUniqueOrThrow({
      where: { sellerId: catalog.seller.id },
    });
    expect(Number(wallet.totalRevenue)).toBe(112_500);
  });

  it("should batch seller ledger and product counters for a multi-item payment", async () => {
    const catalog = await createCatalog();
    const products = [catalog.product];
    for (let index = 0; index < 11; index += 1) {
      products.push(
        await createProduct({
          sellerId: catalog.seller.id,
          categoryId: catalog.category.id,
        }),
      );
    }
    const buyer = await createUser();
    for (const product of products) {
      await addProductToCart(buyer.id, product.id);
    }
    const order = await createOrder(buyer.id, "multi-item-payment-batch-0001");

    const startedAt = Date.now();
    await paymentsService.payMock(buyer.id, {
      orderId: order.id,
      shouldSucceed: true,
    });
    expect(Date.now() - startedAt).toBeLessThan(5_000);
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(products.length);
    expect(
      await prisma.product.count({
        where: {
          id: { in: products.map((product) => product.id) },
          salesCount: 1,
        },
      }),
    ).toBe(products.length);
    const wallet = await prisma.sellerWallet.findUniqueOrThrow({
      where: { sellerId: catalog.seller.id },
    });
    expect(Number(wallet.totalRevenue)).toBe(1_080_000);
    expect(Number(wallet.pendingBalance)).toBe(1_080_000);
  });

  it.each([
    ["disabled", { isActive: false }],
    ["not started", { startsAt: new Date(Date.now() + 60_000) }],
    ["expired", { endsAt: new Date(Date.now() - 60_000) }],
  ])(
    "should reject a %s coupon before creating an order",
    async (_label, overrides) => {
      const { product } = await createCatalog();
      const coupon = await createCoupon(product.id, overrides);
      const buyer = await createUser();
      await cartService.addItem(buyer.id, { productId: product.id });
      const cart = await cartService.getCart(buyer.id);

      await expect(
        cartService.applyCoupon(buyer.id, cart.items[0].id, coupon.code),
      ).rejects.toThrow();
      expect(await prisma.order.count()).toBe(0);
      expect(await prisma.couponRedemption.count()).toBe(0);
    },
  );

  it("should use inclusive start and exclusive end timestamp boundaries", () => {
    const boundary = new Date("2026-08-20T12:00:00.000Z");
    jest.useFakeTimers().setSystemTime(boundary);

    try {
      const eligible = {
        isActive: true,
        startsAt: boundary,
        endsAt: new Date(boundary.getTime() + 1),
        usageLimit: 10,
        usedCount: 0,
        reservedCount: 0,
      };
      expect(couponsService.availabilityError(eligible)).toBeNull();
      expect(
        couponsService.availabilityError({ ...eligible, endsAt: boundary }),
      ).toContain("hết hạn");
    } finally {
      jest.useRealTimers();
    }
  });

  it("should recalculate current coupon rules when the seller edits an applied coupon", async () => {
    const { sellerUser, product } = await createCatalog();
    const coupon = await createCoupon(product.id, { value: 20 });
    const { buyer } = await prepareBuyer(product.id, coupon.code);

    await couponsService.updateSellerCoupon(
      sellerUser.id,
      product.id,
      coupon.id,
      { value: 10 },
    );

    const order = await createOrder(buyer.id, "edited-coupon-order-0001");

    expect(order).toMatchObject({ discountTotal: 10_000, total: 90_000 });
    expect(order.items[0]).toMatchObject({
      couponCode: coupon.code,
      couponValue: 10,
      discountAmount: 10_000,
      totalPrice: 90_000,
    });
  });

  it("should normalize coupon codes consistently when applying to the cart", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { code: "NORMALIZE20" });
    const buyer = await createUser();
    const cart = await addProductToCart(
      buyer.id,
      product.id,
      `  ${coupon.code.toLowerCase()}  `,
    );

    expect(cart.items[0].coupon).toMatchObject({
      id: coupon.id,
      code: "NORMALIZE20",
    });
    expect(cart.items[0].discountAmount).toBe(20_000);
  });

  it("should reject checkout when the seller disables an applied coupon", async () => {
    const { sellerUser, product } = await createCatalog();
    const coupon = await createCoupon(product.id);
    const { buyer } = await prepareBuyer(product.id, coupon.code);

    await couponsService.disableSellerCoupon(
      sellerUser.id,
      product.id,
      coupon.id,
    );
    const cart = await cartService.getCart(buyer.id);

    expect(cart.items[0].couponError).toContain("tạm dừng");
    await expect(
      createOrder(buyer.id, "disabled-after-apply-order-0001"),
    ).rejects.toThrow();
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.couponRedemption.count()).toBe(0);
  });

  it("should treat a soft-deleted applied coupon as unavailable", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id);
    const { buyer } = await prepareBuyer(product.id, coupon.code);

    await prisma.coupon.update({
      where: { id: coupon.id },
      data: { deletedAt: new Date() },
    });
    const cart = await cartService.getCart(buyer.id);

    expect(cart.items[0].couponError).toContain("không còn khả dụng");
    await expect(
      createOrder(buyer.id, "deleted-after-apply-order-0001"),
    ).rejects.toThrow();
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.couponRedemption.count()).toBe(0);
  });

  it("should preserve the paid order snapshot after a coupon is edited and disabled", async () => {
    const { sellerUser, product } = await createCatalog();
    const coupon = await createCoupon(product.id, { value: 20 });
    const { buyer } = await prepareBuyer(product.id, coupon.code);
    const order = await createOrder(buyer.id, "historical-coupon-order-0001");
    await paymentsService.payMock(buyer.id, {
      orderId: order.id,
      shouldSucceed: true,
    });

    await couponsService.updateSellerCoupon(
      sellerUser.id,
      product.id,
      coupon.id,
      { value: 5 },
    );
    await couponsService.disableSellerCoupon(
      sellerUser.id,
      product.id,
      coupon.id,
    );

    const history = await ordersService.findOne(
      buyer.id,
      RoleName.user,
      order.id,
    );
    const sale = await prisma.sellerTransaction.findFirstOrThrow({
      where: { orderId: order.id },
    });
    expect(history).toMatchObject({ discountTotal: 20_000, total: 80_000 });
    expect(history.items[0]).toMatchObject({
      couponCode: coupon.code,
      couponValue: 20,
      discountAmount: 20_000,
      totalPrice: 80_000,
    });
    expect(Number(sale.grossAmount)).toBe(80_000);
  });

  it("should reject a coupon scoped to another product", async () => {
    const catalog = await createCatalog();
    const secondProduct = await createProduct(
      { sellerId: catalog.seller.id, categoryId: catalog.category.id },
      50_000,
    );
    const coupon = await createCoupon(catalog.product.id);
    const buyer = await createUser();
    await cartService.addItem(buyer.id, { productId: secondProduct.id });
    const cart = await cartService.getCart(buyer.id);

    await expect(
      cartService.applyCoupon(buyer.id, cart.items[0].id, coupon.code),
    ).rejects.toThrow();
    expect(await prisma.order.count()).toBe(0);
  });

  it("should ignore forged financial fields and recalculate the order server-side", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id, { value: 10 });
    const { buyer } = await prepareBuyer(product.id, coupon.code);

    const order = await ordersService.createFromCart(buyer.id, {
      idempotencyKey: "backend-authority-order-0001",
      total: 1,
      discountAmount: 99_999,
    } as any);

    expect(order.subtotal).toBe(100_000);
    expect(order.discountTotal).toBe(10_000);
    expect(order.total).toBe(90_000);
  });

  it("should roll back order, items, counters and reservations if reservation creation fails", async () => {
    const catalog = await createCatalog();
    const secondProduct = await createProduct(
      { sellerId: catalog.seller.id, categoryId: catalog.category.id },
      50_000,
    );
    const firstCoupon = await createCoupon(catalog.product.id);
    const secondCoupon = await createCoupon(secondProduct.id);
    const buyer = await createUser();
    await addProductToCart(buyer.id, catalog.product.id, firstCoupon.code);
    await addProductToCart(buyer.id, secondProduct.id, secondCoupon.code);
    const originalReserve =
      couponsService.reserveValidatedCoupon.bind(couponsService);
    let calls = 0;
    const reserveSpy = jest
      .spyOn(couponsService, "reserveValidatedCoupon")
      .mockImplementation(
        async (...args: Parameters<typeof originalReserve>) => {
          calls += 1;
          if (calls === 2) throw new Error("forced reservation failure");
          return originalReserve(...args);
        },
      );

    try {
      await expect(
        createOrder(buyer.id, "reservation-rollback-order-0001"),
      ).rejects.toThrow("forced reservation failure");
    } finally {
      reserveSpy.mockRestore();
    }

    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.orderItem.count()).toBe(0);
    expect(await prisma.couponRedemption.count()).toBe(0);
    await expectCouponCounters(firstCoupon.id, { reserved: 0, used: 0 });
    await expectCouponCounters(secondCoupon.id, { reserved: 0, used: 0 });
  });

  it("should roll back paid status, coupon consumption and payment if wallet recording fails", async () => {
    const { product } = await createCatalog();
    const coupon = await createCoupon(product.id);
    const { buyer } = await prepareBuyer(product.id, coupon.code);
    const order = await createOrder(buyer.id, "payment-rollback-order-0001");
    const walletSpy = jest
      .spyOn(walletService, "recordPayosSale")
      .mockRejectedValueOnce(new Error("forced wallet failure"));

    try {
      await expect(
        paymentsService.payMock(buyer.id, {
          orderId: order.id,
          shouldSucceed: true,
        }),
      ).rejects.toThrow("forced wallet failure");
    } finally {
      walletSpy.mockRestore();
    }

    const [storedOrder, redemption] = await Promise.all([
      prisma.order.findUniqueOrThrow({ where: { id: order.id } }),
      prisma.couponRedemption.findFirstOrThrow({
        where: { orderId: order.id },
      }),
    ]);
    expect(storedOrder.status).toBe(OrderStatus.pending);
    expect(redemption.status).toBe(CouponRedemptionStatus.reserved);
    expect(await prisma.payment.count({ where: { orderId: order.id } })).toBe(
      0,
    );
    expect(
      await prisma.sellerTransaction.count({ where: { orderId: order.id } }),
    ).toBe(0);
    await expectCouponCounters(coupon.id, { reserved: 1, used: 0 });
  });
});
