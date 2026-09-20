import {
  AdminNotificationDeliveryStatus,
  ProductReportReason,
  ProductReportStatus,
  ProductStatus,
  RoleName,
  SellerStatus,
} from "@prisma/client";
import { AdminNotificationDeliveryWorker } from "../../src/notifications/admin-notification-delivery.worker";
import { AdminNotificationService } from "../../src/notifications/admin-notification.service";
import { ProductReportNotificationService } from "../../src/notifications/product-report-notification.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { ReportsService } from "../../src/reports/reports.service";

describe("Product report Admin notification policy (MySQL integration)", () => {
  const prisma = new PrismaService();
  const config: Record<string, string | undefined> = {
    NODE_ENV: "test",
    ADMIN_NOTIFICATION_EMAIL: "admin@integration.test",
    ADMIN_NOTIFICATION_MAX_ATTEMPTS: "1",
    ADMIN_PRODUCT_REPORT_COOLDOWN_MINUTES: "360",
    ADMIN_PRODUCT_REPORT_ESCALATION_THRESHOLD: "5",
    FRONTEND_URL: "http://localhost:3000",
  };
  const configService = {
    get: jest.fn((key: string) => config[key]),
  };
  const mailService = {
    isConfigured: jest.fn(() => true),
    sendNotificationEmail: jest.fn(async (_payload: any) => undefined),
  };
  const adminNotifications = new AdminNotificationService(
    prisma,
    configService as any,
    mailService as any,
  );
  const productReportNotifications = new ProductReportNotificationService(
    prisma,
    configService as any,
    adminNotifications,
  );
  const worker = new AdminNotificationDeliveryWorker(
    prisma,
    configService as any,
    mailService as any,
  );
  const reportsService = new ReportsService(prisma, productReportNotifications);
  let sequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
    sequence = 0;
    config.ADMIN_NOTIFICATION_EMAIL = "admin@integration.test";
    config.ADMIN_PRODUCT_REPORT_COOLDOWN_MINUTES = "360";
    config.ADMIN_PRODUCT_REPORT_ESCALATION_THRESHOLD = "5";
    mailService.isConfigured.mockReset().mockReturnValue(true);
    mailService.sendNotificationEmail.mockReset().mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  async function resetDatabase() {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.productReport.deleteMany();
    await prisma.productReportIncident.deleteMany();
    await prisma.product.deleteMany();
    await prisma.sellerProfile.deleteMany();
    await prisma.category.deleteMany();
    await prisma.user.deleteMany();
    await prisma.role.deleteMany();
  }

  async function createUser(roleName: RoleName = RoleName.user) {
    const userSequence = ++sequence;
    await prisma.role.createMany({
      data: [{ name: roleName }],
      skipDuplicates: true,
    });
    const role = await prisma.role.findUniqueOrThrow({
      where: { name: roleName },
    });
    return prisma.user.create({
      data: {
        email: `${roleName}-${userSequence}@integration.test`,
        username: `${roleName}-${userSequence}`,
        fullName: `${roleName} ${userSequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function createFixture() {
    const sellerUser = await createUser(RoleName.seller);
    const admin = await createUser(RoleName.admin);
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: `Report Shop ${sequence}`,
        slug: `report-shop-${sequence}`,
        status: SellerStatus.approved,
      },
    });
    const category = await prisma.category.create({
      data: {
        name: `Report Category ${sequence}`,
        slug: `report-category-${sequence}`,
      },
    });
    const product = await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: `Reported Product ${sequence}`,
        slug: `reported-product-${sequence}`,
        description: "Integration product",
        price: 100_000,
        status: ProductStatus.approved,
      },
    });
    return { sellerUser, admin, seller, product };
  }

  async function reportProduct(
    productId: string,
    reason: ProductReportReason = ProductReportReason.other,
  ) {
    const reporter = await createUser();
    return reportsService.create(reporter.id, productId, {
      reason,
      description: `Product report description ${sequence}`,
    });
  }

  async function deliveries() {
    return prisma.adminNotificationDelivery.findMany({
      orderBy: { createdAt: "asc" },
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

  it("queues the FIRST email without waiting for five-second SMTP", async () => {
    const fixture = await createFixture();
    mockFiveSecondSmtp();
    const startedAt = Date.now();
    const report = await reportProduct(fixture.product.id);
    expect(Date.now() - startedAt).toBeLessThan(4_500);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    const pending = await deliveries();

    expect(await prisma.productReport.count()).toBe(1);
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({
      eventType: "PRODUCT_REPORT_FIRST",
      entityId: report.incidentId,
      status: AdminNotificationDeliveryStatus.PENDING,
      attempts: 0,
    });
    restoreFastSmtp();
    await worker.processOnce();
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        ctaUrl: `http://localhost:3000/admin/reports/${report.id}`,
        body: expect.stringContaining("Số báo cáo đang cần xử lý: 1"),
      }),
    );
    expect(report).not.toHaveProperty("notificationStatus");
  });

  it("persists a second report in the incident without another email", async () => {
    const fixture = await createFixture();
    await reportProduct(fixture.product.id);
    await reportProduct(fixture.product.id);

    expect(await prisma.productReport.count()).toBe(2);
    expect(await prisma.adminNotificationDelivery.count()).toBe(1);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    expect(
      await prisma.productReportIncident.findUniqueOrThrow({
        where: { activeKey: fixture.product.id },
      }),
    ).toMatchObject({ activeReportCount: 2, closedAt: null });
  });

  it("persists 20 reports while bounding email attempts to FIRST plus one escalation", async () => {
    const fixture = await createFixture();
    for (let index = 0; index < 20; index += 1) {
      await reportProduct(fixture.product.id);
    }

    expect(await prisma.productReport.count()).toBe(20);
    expect(await prisma.adminNotificationDelivery.count()).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    expect((await deliveries()).map((item) => item.eventType)).toEqual([
      "PRODUCT_REPORT_FIRST",
      "PRODUCT_REPORT_ESCALATED",
    ]);
  });

  it("sends the threshold escalation exactly when active count reaches five", async () => {
    const fixture = await createFixture();
    for (let index = 0; index < 4; index += 1) {
      await reportProduct(fixture.product.id);
    }
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();

    await reportProduct(fixture.product.id);

    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    const escalation = (await deliveries())[1];
    expect(escalation.eventType).toBe("PRODUCT_REPORT_ESCALATED");
    expect(escalation.metadata).toMatchObject({
      escalationReason: "THRESHOLD",
      activeReportCount: 5,
      threshold: 5,
    });
  });

  it("falls back safely when cooldown and threshold configuration are invalid", async () => {
    const fixture = await createFixture();
    config.ADMIN_PRODUCT_REPORT_COOLDOWN_MINUTES = "0";
    config.ADMIN_PRODUCT_REPORT_ESCALATION_THRESHOLD = "not-a-number";

    for (let index = 0; index < 5; index += 1) {
      await reportProduct(fixture.product.id);
    }

    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    expect((await deliveries())[1].metadata).toMatchObject({
      escalationReason: "THRESHOLD",
      activeReportCount: 5,
      threshold: 5,
      cooldownMinutes: 360,
    });
  });

  it("does not repeat threshold escalation for reports six and seven", async () => {
    const fixture = await createFixture();
    for (let index = 0; index < 7; index += 1) {
      await reportProduct(fixture.product.id);
    }

    expect(await prisma.productReport.count()).toBe(7);
    expect(await prisma.adminNotificationDelivery.count()).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("lets a high-risk report trigger one escalation before threshold", async () => {
    const fixture = await createFixture();
    await reportProduct(fixture.product.id, ProductReportReason.other);
    await reportProduct(fixture.product.id, ProductReportReason.copyright);

    expect(await prisma.productReport.count()).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    expect((await deliveries())[1].metadata).toMatchObject({
      escalationReason: "HIGH_RISK",
      highRiskReason: ProductReportReason.copyright,
    });
  });

  it("upgrades a high-risk first report without sending two emails", async () => {
    const fixture = await createFixture();
    await reportProduct(fixture.product.id, ProductReportReason.spam_or_scam);

    expect(await prisma.adminNotificationDelivery.count()).toBe(1);
    const [delivery] = await deliveries();
    expect(delivery.subject).toContain("Cảnh báo nghiêm trọng");
    expect(delivery.message).toContain("Phân loại: HIGH RISK");
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("dedupes repeated high-risk reports within the same incident", async () => {
    const fixture = await createFixture();
    await reportProduct(fixture.product.id);
    await reportProduct(fixture.product.id, ProductReportReason.copyright);
    await reportProduct(fixture.product.id, ProductReportReason.spam_or_scam);
    await reportProduct(fixture.product.id, ProductReportReason.copyright);

    expect(await prisma.productReport.count()).toBe(4);
    expect(await prisma.adminNotificationDelivery.count()).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("combines high-risk and threshold into one escalation email", async () => {
    const fixture = await createFixture();
    for (let index = 0; index < 4; index += 1) {
      await reportProduct(fixture.product.id);
    }
    await reportProduct(fixture.product.id, ProductReportReason.copyright);

    expect(await prisma.adminNotificationDelivery.count()).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    expect((await deliveries())[1].metadata).toMatchObject({
      escalationReason: "HIGH_RISK_AND_THRESHOLD",
      activeReportCount: 5,
    });
  });

  it("claims concurrent first reports once while persisting both", async () => {
    const fixture = await createFixture();
    const reporters = await Promise.all([createUser(), createUser()]);

    await Promise.all(
      reporters.map((reporter) =>
        reportsService.create(reporter.id, fixture.product.id, {
          reason: ProductReportReason.other,
          description: `Concurrent first report from ${reporter.id}`,
        }),
      ),
    );

    expect(await prisma.productReport.count()).toBe(2);
    expect(await prisma.productReportIncident.count()).toBe(1);
    expect(await prisma.adminNotificationDelivery.count()).toBe(1);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("claims concurrent threshold crossing once", async () => {
    const fixture = await createFixture();
    for (let index = 0; index < 4; index += 1) {
      await reportProduct(fixture.product.id);
    }
    const reporters = await Promise.all([createUser(), createUser()]);

    await Promise.all(
      reporters.map((reporter) =>
        reportsService.create(reporter.id, fixture.product.id, {
          reason: ProductReportReason.other,
          description: `Concurrent threshold report from ${reporter.id}`,
        }),
      ),
    );

    expect(await prisma.productReport.count()).toBe(6);
    expect(await prisma.adminNotificationDelivery.count()).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    expect(
      await prisma.adminNotificationDelivery.count({
        where: { eventType: "PRODUCT_REPORT_ESCALATED" },
      }),
    ).toBe(1);
  });

  it("starts a new incident after all actionable reports are resolved", async () => {
    const fixture = await createFixture();
    const first = await reportProduct(fixture.product.id);
    const second = await reportProduct(fixture.product.id);
    await reportsService.updateAdmin(fixture.admin.id, first.id, {
      status: ProductReportStatus.resolved,
    });
    await reportsService.updateAdmin(fixture.admin.id, second.id, {
      status: ProductReportStatus.rejected,
    });

    const closedIncident = await prisma.productReportIncident.findUniqueOrThrow(
      {
        where: { id: first.incidentId! },
      },
    );
    expect(closedIncident).toMatchObject({
      activeKey: null,
      activeReportCount: 0,
    });
    expect(closedIncident.closedAt).toBeInstanceOf(Date);

    const next = await reportProduct(fixture.product.id);
    expect(next.incidentId).not.toBe(first.incidentId);
    expect(await prisma.productReportIncident.count()).toBe(2);
    expect(
      await prisma.adminNotificationDelivery.count({
        where: { eventType: "PRODUCT_REPORT_FIRST" },
      }),
    ).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("persists the report and records FAILED when SMTP fails", async () => {
    const fixture = await createFixture();
    mailService.sendNotificationEmail.mockRejectedValueOnce(
      new Error("SMTP password=integration-secret unavailable"),
    );

    const report = await reportProduct(fixture.product.id);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    await worker.processOnce();
    const stored = (await deliveries())[0];

    expect(await prisma.productReport.count({ where: { id: report.id } })).toBe(
      1,
    );
    expect(stored.status).toBe(AdminNotificationDeliveryStatus.FAILED);
    expect(stored.attempts).toBe(1);
    expect(stored.lastError).toContain("[REDACTED]");
    expect(stored.lastError).not.toContain("integration-secret");

    await reportProduct(fixture.product.id);
    expect(await prisma.productReport.count()).toBe(2);
    expect(await prisma.adminNotificationDelivery.count()).toBe(1);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
  });

  it("persists the report and records SKIPPED when recipient is missing", async () => {
    const fixture = await createFixture();
    config.ADMIN_NOTIFICATION_EMAIL = "";

    const report = await reportProduct(fixture.product.id);
    const stored = (await deliveries())[0];

    expect(await prisma.productReport.count({ where: { id: report.id } })).toBe(
      1,
    );
    expect(stored.status).toBe(AdminNotificationDeliveryStatus.SKIPPED);
    expect(stored.attempts).toBe(0);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("does not count five historical resolved reports in a new incident", async () => {
    const fixture = await createFixture();
    const reports: Awaited<ReturnType<typeof reportProduct>>[] = [];
    for (let index = 0; index < 5; index += 1) {
      reports.push(await reportProduct(fixture.product.id));
    }
    for (const report of reports) {
      await reportsService.updateAdmin(fixture.admin.id, report.id, {
        status: ProductReportStatus.resolved,
      });
    }

    const next = await reportProduct(fixture.product.id);
    const nextIncident = await prisma.productReportIncident.findUniqueOrThrow({
      where: { id: next.incidentId! },
    });

    expect(nextIncident.activeReportCount).toBe(1);
    expect(nextIncident.id).not.toBe(reports[0].incidentId);
    expect(
      await prisma.adminNotificationDelivery.count({
        where: { eventType: "PRODUCT_REPORT_FIRST" },
      }),
    ).toBe(2);
  });
});
