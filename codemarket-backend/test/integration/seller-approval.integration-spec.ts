import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { RoleName, SellerStatus } from "@prisma/client";
import { Readable } from "node:stream";
import { AdminController } from "../../src/admin/admin.controller";
import { AdminService } from "../../src/admin/admin.service";
import { MailService } from "../../src/auth/mail.service";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { CouponsService } from "../../src/coupons/coupons.service";
import { OrdersController } from "../../src/orders/orders.controller";
import { OrdersService } from "../../src/orders/orders.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SellerApprovalGuard } from "../../src/seller/seller-approval.guard";
import { SellerApprovalService } from "../../src/seller/seller-approval.service";
import { SellerController } from "../../src/seller/seller.controller";
import { SellerService } from "../../src/seller/seller.service";
import { WalletController } from "../../src/wallet/wallet.controller";
import { PayoutEvidenceService } from "../../src/wallet/payout-evidence.service";
import { WalletService } from "../../src/wallet/wallet.service";

describe("Seller approval workflow (MySQL integration)", () => {
  const jwtSecret = "seller-approval-integration-secret";
  const prisma = new PrismaService();
  let app: INestApplication;
  let baseUrl: string;
  let jwtService: JwtService;
  let adminId: string;
  let sellerUserId: string;
  let sellerProfileId: string;
  let userId: string;
  let sequence = 0;

  const sellerService = {
    getProfile: jest.fn((currentUserId: string) =>
      prisma.sellerProfile.findUnique({ where: { userId: currentUserId } }),
    ),
    upsertProfile: jest.fn(),
    uploadProfileAvatar: jest.fn(),
    becomeSeller: jest.fn(),
    listProducts: jest.fn().mockResolvedValue([]),
    createProduct: jest.fn().mockResolvedValue({ id: "created-product" }),
    getProduct: jest.fn(),
    updateProduct: jest.fn(),
    getActiveSource: jest.fn().mockResolvedValue({
      id: "source-file",
      originalName: "seller-source.zip",
      fileExt: ".zip",
      mimeType: "application/zip",
      size: 4,
      isActive: true,
      createdAt: new Date("2026-09-02T07:30:00.000Z"),
      updatedAt: new Date("2026-09-02T07:30:00.000Z"),
    }),
    prepareSourceDownload: jest.fn().mockResolvedValue({
      stream: Readable.from(Buffer.from("test")),
      fileName: 'unsafe\r\nname "source".zip',
      mimeType: "application/zip",
      size: 4,
    }),
    submitProduct: jest.fn(),
    hideProduct: jest.fn(),
    showProduct: jest.fn(),
    softDeleteProduct: jest.fn(),
    uploadImages: jest.fn(),
    deleteImage: jest.fn(),
    reorderImages: jest.fn(),
    uploadSourceFile: jest.fn(),
    listOrders: jest.fn().mockResolvedValue([]),
    getOrder: jest.fn(),
    getRevenue: jest.fn().mockResolvedValue({ totalRevenue: 0 }),
    listReviews: jest.fn().mockResolvedValue([]),
  };
  const walletService = {
    getSellerWallet: jest.fn().mockResolvedValue({ availableBalance: 0 }),
    getSellerTransactions: jest.fn().mockResolvedValue({ items: [] }),
    getPayoutMethod: jest.fn().mockResolvedValue(null),
    updatePayoutMethod: jest.fn(),
    listSellerPayouts: jest.fn().mockResolvedValue({ items: [] }),
    getPayoutLimits: jest.fn().mockResolvedValue({ availableBalance: 0 }),
    createPayoutRequest: jest.fn(),
  };
  const ordersService = {
    createFromCart: jest.fn(),
    findUserOrders: jest.fn(),
    findSellerOrders: jest.fn().mockResolvedValue([]),
    findAllAdmin: jest.fn(),
    findOne: jest.fn(),
  };
  const couponsService = {} as CouponsService;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [
        SellerController,
        WalletController,
        OrdersController,
        AdminController,
      ],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        SellerApprovalGuard,
        SellerApprovalService,
        AdminService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === "JWT_ACCESS_SECRET" ? jwtSecret : undefined,
          },
        },
        { provide: SellerService, useValue: sellerService },
        { provide: WalletService, useValue: walletService },
        { provide: PayoutEvidenceService, useValue: {} },
        { provide: OrdersService, useValue: ordersService },
        { provide: MailService, useValue: {} },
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
  });

  beforeEach(async () => {
    jest.clearAllMocks();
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
        email: `${roleName}-${sequence}@seller-approval.test`,
        username: `${roleName}-${sequence}-approval`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function seedActors() {
    const admin = await createUser(RoleName.admin);
    const sellerUser = await createUser(RoleName.seller);
    const user = await createUser(RoleName.user);
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: "Approval Test Shop",
        slug: "approval-test-shop",
        status: SellerStatus.pending,
      },
    });
    adminId = admin.id;
    sellerUserId = sellerUser.id;
    sellerProfileId = seller.id;
    userId = user.id;
  }

  function tokenFor(id: string) {
    return jwtService.sign({ sub: id });
  }

  function request(path: string, user: string, init: RequestInit = {}) {
    return fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${tokenFor(user)}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
  }

  async function updateStatus(status: SellerStatus) {
    return request(`/admin/sellers/${sellerProfileId}/status`, adminId, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  it("allows a pending seller to view and edit profile but blocks business endpoints", async () => {
    expect((await request("/seller/profile", sellerUserId)).status).toBe(200);
    expect(
      (
        await request("/seller/products", sellerUserId, {
          method: "POST",
          body: JSON.stringify({
            categoryId: "category",
            title: "Valid product",
            description: "Description",
            price: 100000,
          }),
        })
      ).status,
    ).toBe(403);
    expect((await request("/seller/orders", sellerUserId)).status).toBe(403);
    expect((await request("/seller/revenue", sellerUserId)).status).toBe(403);
    expect((await request("/seller/wallet", sellerUserId)).status).toBe(403);
    expect((await request("/seller/payouts", sellerUserId)).status).toBe(403);
  });

  it("allows an approved seller to perform seller business operations", async () => {
    expect((await updateStatus(SellerStatus.approved)).status).toBe(200);

    const response = await request("/seller/products", sellerUserId, {
      method: "POST",
      body: JSON.stringify({
        categoryId: "category",
        title: "Valid product",
        description: "Description",
        price: 100000,
      }),
    });
    expect(response.status).toBe(201);
    expect(sellerService.createProduct).toHaveBeenCalledTimes(1);
    expect((await request("/seller/orders", sellerUserId)).status).toBe(200);
    expect((await request("/seller/revenue", sellerUserId)).status).toBe(200);
    expect((await request("/seller/wallet", sellerUserId)).status).toBe(200);
  });

  it("guards source metadata and download routes with seller approval", async () => {
    expect(
      (await request("/seller/products/product-a/source", sellerUserId)).status,
    ).toBe(403);
    expect(
      (
        await request(
          "/seller/products/product-a/source/download",
          sellerUserId,
        )
      ).status,
    ).toBe(403);
    expect(sellerService.getActiveSource).not.toHaveBeenCalled();
    expect(sellerService.prepareSourceDownload).not.toHaveBeenCalled();

    expect((await updateStatus(SellerStatus.approved)).status).toBe(200);

    const metadata = await request(
      "/seller/products/product-a/source",
      sellerUserId,
    );
    expect(metadata.status).toBe(200);
    const metadataBody = await metadata.json();
    expect(metadataBody).toMatchObject({
      originalName: "seller-source.zip",
      isActive: true,
    });
    expect(metadataBody).not.toHaveProperty("storageKey");
    expect(metadataBody).not.toHaveProperty("bucket");
    expect(metadataBody).not.toHaveProperty("path");
    expect(sellerService.getActiveSource).toHaveBeenCalledWith(
      sellerUserId,
      RoleName.seller,
      "product-a",
    );

    const download = await request(
      "/seller/products/product-a/source/download",
      sellerUserId,
    );
    expect(download.status).toBe(200);
    expect(download.headers.get("content-type")).toBe("application/zip");
    expect(download.headers.get("content-length")).toBe("4");
    expect(download.headers.get("cache-control")).toBe("private, no-store");
    expect(download.headers.get("x-content-type-options")).toBe("nosniff");
    const disposition = download.headers.get("content-disposition") ?? "";
    expect(disposition).toContain("attachment;");
    expect(disposition).not.toContain("\r");
    expect(disposition).not.toContain("\n");
    await expect(download.text()).resolves.toBe("test");
    expect(sellerService.prepareSourceDownload).toHaveBeenCalledWith(
      sellerUserId,
      RoleName.seller,
      "product-a",
    );
  });

  it("blocks rejected and suspended sellers immediately, then restores access", async () => {
    expect((await updateStatus(SellerStatus.rejected)).status).toBe(200);
    const rejected = await request("/seller/products", sellerUserId);
    expect(rejected.status).toBe(403);
    expect((await rejected.json()).message).toContain("chưa được chấp thuận");

    expect((await updateStatus(SellerStatus.approved)).status).toBe(200);
    expect((await request("/seller/products", sellerUserId)).status).toBe(200);

    expect((await updateStatus(SellerStatus.suspended)).status).toBe(200);
    const suspended = await request("/seller/products", sellerUserId);
    expect(suspended.status).toBe(403);
    expect((await suspended.json()).message).toContain("tạm ngưng");

    expect((await updateStatus(SellerStatus.approved)).status).toBe(200);
    expect((await request("/seller/products", sellerUserId)).status).toBe(200);
  });

  it("rejects invalid transitions and records valid transitions in AuditLog", async () => {
    expect((await updateStatus(SellerStatus.approved)).status).toBe(200);
    expect((await updateStatus(SellerStatus.rejected)).status).toBe(409);

    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: "seller_profile",
        entityId: sellerProfileId,
        action: "admin.seller.approved",
      },
    });
    expect(audit?.actorId).toBe(adminId);
    expect(audit?.metadata).toMatchObject({
      previousStatus: SellerStatus.pending,
      newStatus: SellerStatus.approved,
      userId: sellerUserId,
    });
  });

  it("lists, filters, and returns seller details for Admin", async () => {
    const list = await request(
      "/admin/sellers?status=pending&q=Approval",
      adminId,
    );
    expect(list.status).toBe(200);
    const listBody = await list.json();
    expect(listBody.total).toBe(1);
    expect(listBody.items[0]).toMatchObject({
      id: sellerProfileId,
      shopName: "Approval Test Shop",
      status: SellerStatus.pending,
      user: { id: sellerUserId },
    });

    const detail = await request(`/admin/sellers/${sellerProfileId}`, adminId);
    expect(detail.status).toBe(200);
    await expect(detail.json()).resolves.toMatchObject({
      id: sellerProfileId,
      status: SellerStatus.pending,
    });

    expect(
      (await request("/admin/sellers?status=not-a-status", adminId)).status,
    ).toBe(400);
  });

  it("permits only one of two concurrent transitions from the same state", async () => {
    const [approve, reject] = await Promise.all([
      updateStatus(SellerStatus.approved),
      updateStatus(SellerStatus.rejected),
    ]);
    expect([approve.status, reject.status].sort()).toEqual([200, 409]);
    expect(
      await prisma.auditLog.count({ where: { entityId: sellerProfileId } }),
    ).toBe(1);
  });

  it("does not let users or sellers call the Admin moderation endpoint", async () => {
    const path = `/admin/sellers/${sellerProfileId}/status`;
    const init = {
      method: "PATCH",
      body: JSON.stringify({ status: SellerStatus.approved }),
    };
    expect((await request(path, userId, init)).status).toBe(403);
    expect((await request(path, sellerUserId, init)).status).toBe(403);

    const unchanged = await prisma.sellerProfile.findUniqueOrThrow({
      where: { id: sellerProfileId },
      select: { status: true },
    });
    expect(unchanged.status).toBe(SellerStatus.pending);
  });
});
