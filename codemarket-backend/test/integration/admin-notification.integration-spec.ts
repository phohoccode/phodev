import { AdminNotificationDeliveryStatus } from "@prisma/client";
import { AdminNotificationDeliveryWorker } from "../../src/notifications/admin-notification-delivery.worker";
import {
  AdminNotificationInput,
  AdminNotificationService,
} from "../../src/notifications/admin-notification.service";
import { PrismaService } from "../../src/prisma/prisma.service";

describe("Admin notification durable async delivery (MySQL integration)", () => {
  const prisma = new PrismaService();
  const config: Record<string, string | undefined> = {
    NODE_ENV: "test",
    ADMIN_NOTIFICATION_EMAIL: "admin@integration.test",
    ADMIN_NOTIFICATION_MAX_ATTEMPTS: "3",
    ADMIN_NOTIFICATION_RETRY_BACKOFF_MS: "0,0,0",
    FRONTEND_URL: "http://localhost:3000",
  };
  const configService = { get: jest.fn((key: string) => config[key]) };
  const mailService = {
    isConfigured: jest.fn(() => true),
    sendNotificationEmail: jest.fn(async () => undefined),
  };
  const service = new AdminNotificationService(
    prisma,
    configService as any,
    mailService as any,
  );
  const worker = new AdminNotificationDeliveryWorker(
    prisma,
    configService as any,
    mailService as any,
  );
  const secondWorker = new AdminNotificationDeliveryWorker(
    prisma,
    configService as any,
    mailService as any,
  );

  const notification = (idempotencyKey: string): AdminNotificationInput => ({
    eventType: "INTEGRATION_EVENT",
    entityId: "entity-1",
    idempotencyKey,
    subject: "Admin notification integration test",
    title: "Action required",
    message: "Review the integration fixture.",
    actionUrl: "/admin/example/entity-1",
    actionLabel: "Review",
    metadata: { source: "integration-test" },
  });

  beforeAll(async () => prisma.$connect());

  beforeEach(async () => {
    await prisma.adminNotificationDelivery.deleteMany();
    config.ADMIN_NOTIFICATION_EMAIL = "admin@integration.test";
    config.ADMIN_NOTIFICATION_MAX_ATTEMPTS = "3";
    mailService.isConfigured.mockReset().mockReturnValue(true);
    mailService.sendNotificationEmail.mockReset().mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.$disconnect();
  });

  it("returns after durable enqueue without waiting for a five-second SMTP send", async () => {
    mailService.sendNotificationEmail.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(resolve, 5_000)),
    );

    const startedAt = Date.now();
    const result = await service.notify(notification("slow-smtp"));
    const requestPathMs = Date.now() - startedAt;
    const pending = await find("slow-smtp");

    expect(result).toEqual({ status: "QUEUED", deliveryId: pending.id });
    expect(pending.status).toBe(AdminNotificationDeliveryStatus.PENDING);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
    expect(requestPathMs).toBeLessThan(1_000);

    const workerStartedAt = Date.now();
    await worker.processOnce();
    const smtpPathMs = Date.now() - workerStartedAt;
    const sent = await find("slow-smtp");
    expect(smtpPathMs).toBeGreaterThanOrEqual(4_500);
    expect(sent.status).toBe(AdminNotificationDeliveryStatus.SENT);
    expect(sent.attempts).toBe(1);
    expect(sent.sentAt).toBeInstanceOf(Date);
  });

  it("dedupes sequential and concurrent enqueue calls before delivery", async () => {
    const first = await service.notify(notification("sequential"));
    const duplicate = await service.notify(notification("sequential"));
    const concurrent = await Promise.all([
      service.notify(notification("concurrent")),
      service.notify(notification("concurrent")),
    ]);

    expect(first.status).toBe("QUEUED");
    expect(duplicate.status).toBe("DUPLICATE");
    expect(concurrent.map((item) => item.status).sort()).toEqual([
      "DUPLICATE",
      "QUEUED",
    ]);
    expect(await prisma.adminNotificationDelivery.count()).toBe(2);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();

    await worker.processOnce();
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(2);
  });

  it("retries a temporary SMTP failure and then marks SENT", async () => {
    const temporary = Object.assign(new Error("SMTP password=secret timeout"), {
      code: "ETIMEDOUT",
    });
    mailService.sendNotificationEmail
      .mockRejectedValueOnce(temporary)
      .mockResolvedValueOnce(undefined);
    await service.notify(notification("temporary-failure"));

    await worker.processOnce();
    const retry = await find("temporary-failure");
    expect(retry).toMatchObject({
      status: AdminNotificationDeliveryStatus.PENDING,
      attempts: 1,
    });
    expect(retry.lastError).toContain("[REDACTED]");
    expect(retry.lastError).not.toContain("secret");

    await worker.processOnce();
    expect(await find("temporary-failure")).toMatchObject({
      status: AdminNotificationDeliveryStatus.SENT,
      attempts: 2,
      lastError: null,
    });
  });

  it("marks a permanent SMTP failure terminal without retrying", async () => {
    mailService.sendNotificationEmail.mockRejectedValue(
      Object.assign(new Error("SMTP authentication rejected"), {
        code: "EAUTH",
      }),
    );
    await service.notify(notification("permanent-failure"));
    await worker.processOnce();

    expect(await find("permanent-failure")).toMatchObject({
      status: AdminNotificationDeliveryStatus.FAILED,
      attempts: 1,
    });
    await worker.processOnce();
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
  });

  it("stops temporary retries at the configured maximum", async () => {
    mailService.sendNotificationEmail.mockRejectedValue(
      Object.assign(new Error("Temporary connection failure"), {
        code: "ECONNECTION",
      }),
    );
    await service.notify(notification("max-attempts"));
    await worker.processOnce();
    await worker.processOnce();
    await worker.processOnce();

    expect(await find("max-attempts")).toMatchObject({
      status: AdminNotificationDeliveryStatus.FAILED,
      attempts: 3,
    });
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(3);
  });

  it("allows only one atomic claim across two worker instances", async () => {
    await service.notify(notification("multi-worker"));
    await Promise.all([worker.processOnce(), secondWorker.processOnce()]);

    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
    expect((await find("multi-worker")).status).toBe(
      AdminNotificationDeliveryStatus.SENT,
    );
  });

  it("discovers a pending delivery after a worker restart", async () => {
    await service.notify(notification("restart-persistence"));
    const restartedWorker = new AdminNotificationDeliveryWorker(
      prisma,
      configService as any,
      mailService as any,
    );
    await restartedWorker.processOnce();

    expect((await find("restart-persistence")).status).toBe(
      AdminNotificationDeliveryStatus.SENT,
    );
  });

  it("recovers stale PROCESSING leases, including a missing lock timestamp", async () => {
    await service.notify(notification("stale-processing"));
    await service.notify(notification("missing-lock-timestamp"));
    await prisma.adminNotificationDelivery.update({
      where: { idempotencyKey: "stale-processing" },
      data: {
        status: AdminNotificationDeliveryStatus.PROCESSING,
        lockedAt: new Date(Date.now() - 5 * 60_000),
        lockedBy: "crashed-worker",
      },
    });
    await prisma.adminNotificationDelivery.update({
      where: { idempotencyKey: "missing-lock-timestamp" },
      data: {
        status: AdminNotificationDeliveryStatus.PROCESSING,
        lockedAt: null,
        lockedBy: "crashed-worker",
      },
    });

    await worker.processOnce();
    expect(await find("stale-processing")).toMatchObject({
      status: AdminNotificationDeliveryStatus.SENT,
      attempts: 1,
      lockedAt: null,
      lockedBy: null,
    });
    expect((await find("missing-lock-timestamp")).status).toBe(
      AdminNotificationDeliveryStatus.SENT,
    );
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(2);
  });

  it("persists SKIPPED without SMTP for missing recipient or configuration", async () => {
    config.ADMIN_NOTIFICATION_EMAIL = "";
    const missing = await service.notify(notification("missing-recipient"));
    config.ADMIN_NOTIFICATION_EMAIL = "admin@integration.test";
    mailService.isConfigured.mockReturnValue(false);
    const unavailable = await service.notify(notification("smtp-unavailable"));

    expect(missing.status).toBe("SKIPPED");
    expect(unavailable.status).toBe("SKIPPED");
    expect((await find("missing-recipient")).status).toBe(
      AdminNotificationDeliveryStatus.SKIPPED,
    );
    expect((await find("smtp-unavailable")).status).toBe(
      AdminNotificationDeliveryStatus.SKIPPED,
    );
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  function find(idempotencyKey: string) {
    return prisma.adminNotificationDelivery.findUniqueOrThrow({
      where: { idempotencyKey },
    });
  }
});
