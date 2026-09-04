import {
  ConflictException,
  NotFoundException,
  ValidationPipe,
  type INestApplication,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import {
  OrderStatus,
  ProductReportReason,
  ProductStatus,
  RoleName,
  SellerStatus,
} from "@prisma/client";
import { AdminService } from "../../src/admin/admin.service";
import { MailService } from "../../src/auth/mail.service";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { CouponsService } from "../../src/coupons/coupons.service";
import { DownloadsService } from "../../src/downloads/downloads.service";
import { ProductReportNotificationService } from "../../src/notifications/product-report-notification.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { ProductsService } from "../../src/products/products.service";
import { ReportsService } from "../../src/reports/reports.service";
import { SellerController } from "../../src/seller/seller.controller";
import { SellerService } from "../../src/seller/seller.service";
import { SellerApprovalGuard } from "../../src/seller/seller-approval.guard";
import { SellerApprovalService } from "../../src/seller/seller-approval.service";
import { StorageService } from "../../src/storage/storage.service";

describe("Product moderation state machine (MySQL integration)", () => {
  const jwtSecret = "product-moderation-integration-secret";
  const prisma = new PrismaService();
  const storageService = {} as StorageService;
  const couponsService = {
    expireReservations: jest.fn().mockResolvedValue(undefined),
  } as unknown as CouponsService;
  let app: INestApplication;
  let baseUrl: string;
  let jwtService: JwtService;
  let sellerService: SellerService;
  let adminService: AdminService;
  let productsService: ProductsService;
  let downloadsService: DownloadsService;
  let reportsService: ReportsService;
  let adminId: string;
  let sellerAUserId: string;
  let sellerBUserId: string;
  let sellerAId: string;
  let buyerId: string;
  let categoryId: string;
  let sequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [SellerController],
      providers: [
        SellerService,
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        SellerApprovalGuard,
        SellerApprovalService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === "JWT_ACCESS_SECRET" ? jwtSecret : undefined,
          },
        },
        { provide: StorageService, useValue: storageService },
        { provide: CouponsService, useValue: couponsService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0);

    baseUrl = await app.getUrl();
    jwtService = moduleRef.get(JwtService);
    sellerService = moduleRef.get(SellerService);
    adminService = new AdminService(
      prisma,
      {} as MailService,
      couponsService,
    );
    productsService = new ProductsService(prisma, couponsService);
    downloadsService = new DownloadsService(prisma, storageService);
    reportsService = new ReportsService(
      prisma,
      {} as ProductReportNotificationService,
    );
  });

  beforeEach(async () => {
    await resetDatabase();
    sequence = 0;
    await seedActors();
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
        email: `${roleName}-${sequence}@product-moderation.test`,
        username: `${roleName}-${sequence}-moderation`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function seedActors() {
    const admin = await createUser(RoleName.admin);
    const sellerAUser = await createUser(RoleName.seller);
    const sellerBUser = await createUser(RoleName.seller);
    const buyer = await createUser(RoleName.user);
    const sellerA = await prisma.sellerProfile.create({
      data: {
        userId: sellerAUser.id,
        shopName: "Moderation Shop A",
        slug: "moderation-shop-a",
        status: SellerStatus.approved,
      },
    });
    await prisma.sellerProfile.create({
      data: {
        userId: sellerBUser.id,
        shopName: "Moderation Shop B",
        slug: "moderation-shop-b",
        status: SellerStatus.approved,
      },
    });
    const category = await prisma.category.create({
      data: { name: "Moderation", slug: "moderation" },
    });

    adminId = admin.id;
    sellerAUserId = sellerAUser.id;
    sellerBUserId = sellerBUser.id;
    sellerAId = sellerA.id;
    buyerId = buyer.id;
    categoryId = category.id;
  }

  async function createProduct(
    status: ProductStatus,
    sellerId = sellerAId,
  ) {
    sequence += 1;
    const product = await prisma.product.create({
      data: {
        sellerId,
        categoryId,
        title: `Moderation Product ${sequence}`,
        slug: `moderation-product-${sequence}`,
        description: "Product moderation integration fixture",
        price: 100_000,
        status,
      },
    });
    await prisma.productFile.create({
      data: {
        productId: product.id,
        originalName: "source.zip",
        fileName: "source.zip",
        fileExt: ".zip",
        mimeType: "application/zip",
        size: 1024,
        path: `test/${product.id}/source.zip`,
        isActive: true,
      },
    });
    return product;
  }

  function tokenFor(userId: string) {
    return jwtService.sign({ sub: userId });
  }

  function sellerPatch(
    userId: string,
    productId: string,
    action: "show" | "submit",
  ) {
    return fetch(`${baseUrl}/api/seller/products/${productId}/${action}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenFor(userId)}` },
    });
  }

  it("allows an approved product to be seller-hidden and shown for review", async () => {
    const product = await createProduct(ProductStatus.approved);

    const hidden = await sellerService.hideProduct(
      sellerAUserId,
      RoleName.seller,
      product.id,
    );
    expect(hidden.status).toBe(ProductStatus.hidden);

    const shown = await sellerService.showProduct(
      sellerAUserId,
      RoleName.seller,
      product.id,
    );
    expect(shown.status).toBe(ProductStatus.pending);
  });

  it("blocks direct seller show and submit APIs for an Admin-hidden product", async () => {
    const product = await createProduct(ProductStatus.approved);
    await adminService.hideProduct(adminId, product.id);
    const pendingBefore = await prisma.product.count({
      where: { status: ProductStatus.pending },
    });

    const showResponse = await sellerPatch(
      sellerAUserId,
      product.id,
      "show",
    );
    const submitResponse = await sellerPatch(
      sellerAUserId,
      product.id,
      "submit",
    );

    expect(showResponse.status).toBe(409);
    expect(submitResponse.status).toBe(409);
    expect((await showResponse.json()).message).toContain(
      "quản trị viên ẩn",
    );
    expect((await submitResponse.json()).message).toContain(
      "quản trị viên ẩn",
    );
    expect(
      await prisma.product.findUniqueOrThrow({
        where: { id: product.id },
        select: { status: true },
      }),
    ).toEqual({ status: ProductStatus.admin_hidden });
    expect(
      await prisma.product.count({ where: { status: ProductStatus.pending } }),
    ).toBe(pendingBefore);
  });

  it("allows content edits without releasing the Admin moderation lock", async () => {
    const product = await createProduct(ProductStatus.approved);
    await adminService.hideProduct(adminId, product.id);

    const updated = await sellerService.updateProduct(
      sellerAUserId,
      RoleName.seller,
      product.id,
      { title: "Corrected product title" },
    );

    expect(updated.title).toBe("Corrected product title");
    expect(updated.status).toBe(ProductStatus.admin_hidden);
  });

  it("allows only Admin restore to release an Admin-hidden product", async () => {
    const product = await createProduct(ProductStatus.approved);
    await adminService.hideProduct(adminId, product.id);

    const restored = await adminService.showProduct(adminId, product.id);

    expect(restored.status).toBe(ProductStatus.approved);
  });

  it("treats hiding from a product report as an Admin moderation lock", async () => {
    const product = await createProduct(ProductStatus.approved);
    const report = await prisma.productReport.create({
      data: {
        reporterId: buyerId,
        productId: product.id,
        sellerId: sellerAId,
        reason: ProductReportReason.inappropriate,
      },
    });

    await reportsService.hideProductFromReport(adminId, report.id);

    await expect(
      sellerService.showProduct(
        sellerAUserId,
        RoleName.seller,
        product.id,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(
      await prisma.product.findUniqueOrThrow({
        where: { id: product.id },
        select: { status: true },
      }),
    ).toEqual({ status: ProductStatus.admin_hidden });
  });

  it("preserves ownership checks for show, submit, and edit", async () => {
    const hiddenProduct = await createProduct(ProductStatus.hidden, sellerAId);
    const draftProduct = await createProduct(ProductStatus.draft, sellerAId);

    await expect(
      sellerService.showProduct(
        sellerBUserId,
        RoleName.seller,
        hiddenProduct.id,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      sellerService.submitProduct(
        sellerBUserId,
        RoleName.seller,
        draftProduct.id,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      sellerService.updateProduct(
        sellerBUserId,
        RoleName.seller,
        draftProduct.id,
        { title: "Unauthorized title" },
      ),
    ).rejects.toMatchObject({ status: 403 });

  });

  it("rejects mass assignment of authoritative product status", async () => {
    const product = await createProduct(ProductStatus.admin_hidden);
    const response = await fetch(
      `${baseUrl}/api/seller/products/${product.id}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${tokenFor(sellerAUserId)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Mass-assigned title",
          status: ProductStatus.approved,
        }),
      },
    );

    expect(response.status).toBe(400);
    expect(
      await prisma.product.findUniqueOrThrow({
        where: { id: product.id },
        select: { title: true, status: true },
      }),
    ).toEqual({ title: product.title, status: ProductStatus.admin_hidden });
  });

  it("keeps Admin-hidden as the final state during concurrent Admin hide and Seller show", async () => {
    for (let index = 0; index < 5; index += 1) {
      const product = await createProduct(ProductStatus.hidden);

      const results = await Promise.allSettled([
        sellerService.showProduct(
          sellerAUserId,
          RoleName.seller,
          product.id,
        ),
        adminService.hideProduct(adminId, product.id),
      ]);

      const sellerResult = results[0];
      if (sellerResult.status === "rejected") {
        expect(sellerResult.reason).toBeInstanceOf(ConflictException);
      }
      expect(
        await prisma.product.findUniqueOrThrow({
          where: { id: product.id },
          select: { status: true },
        }),
      ).toEqual({ status: ProductStatus.admin_hidden });
    }
  });

  it("excludes Admin-hidden products publicly while preserving historical purchase access", async () => {
    const product = await createProduct(ProductStatus.approved);
    const order = await prisma.order.create({
      data: {
        userId: buyerId,
        orderNumber: "MODERATION-HISTORY-ORDER",
        status: OrderStatus.paid,
        subtotal: product.price,
        total: product.price,
        paidAt: new Date(),
      },
    });
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId: product.id,
        sellerId: sellerAId,
        productTitle: product.title,
        productSlug: product.slug,
        unitPrice: product.price,
        totalPrice: product.price,
      },
    });
    await adminService.hideProduct(adminId, product.id);

    await expect(productsService.findBySlug(product.slug)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const purchases = await downloadsService.findPurchasedProducts(buyerId);
    expect(purchases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          product: expect.objectContaining({ id: product.id }),
        }),
      ]),
    );
  });
});
