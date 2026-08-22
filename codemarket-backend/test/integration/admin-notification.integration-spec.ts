import { AdminNotificationDeliveryStatus } from "@prisma/client";
import {
  AdminNotificationInput,
  AdminNotificationService,
} from "../../src/notifications/admin-notification.service";
import { PrismaService } from "../../src/prisma/prisma.service";

describe("AdminNotificationService (MySQL integration)", () => {
  const prisma = new PrismaService();
  const config: Record<string, string | undefined> = {
    ADMIN_NOTIFICATION_EMAIL: "admin@integration.test",
    FRONTEND_URL: "http://localhost:3000",
  };
  const configService = {
    get: jest.fn((key: string) => config[key]),
  };
  const mailService = {
    isConfigured: jest.fn(() => true),
    sendNotificationEmail: jest.fn(async () => undefined),
  };
  const service = new AdminNotificationService(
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

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await prisma.adminNotificationDelivery.deleteMany();
    config.ADMIN_NOTIFICATION_EMAIL = "admin@integration.test";
    mailService.isConfigured.mockReset().mockReturnValue(true);
    mailService.sendNotificationEmail.mockReset().mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.$disconnect();
  });

  it("records a successful delivery and sends exactly once", async () => {
    const result = await service.notify(notification("normal-send"));
    const delivery = await prisma.adminNotificationDelivery.findUniqueOrThrow({
      where: { idempotencyKey: "normal-send" },
    });

    expect(result).toEqual({ status: "SENT", deliveryId: delivery.id });
    expect(delivery.status).toBe(AdminNotificationDeliveryStatus.SENT);
    expect(delivery.attempts).toBe(1);
    expect(delivery.sentAt).toBeInstanceOf(Date);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "admin@integration.test",
        ctaUrl: "http://localhost:3000/admin/example/entity-1",
      }),
    );
  });

  it("returns DUPLICATE for a sequential duplicate without sending again", async () => {
    const first = await service.notify(notification("sequential-duplicate"));
    const second = await service.notify(notification("sequential-duplicate"));

    expect(first.status).toBe("SENT");
    expect(second.status).toBe("DUPLICATE");
    expect(
      await prisma.adminNotificationDelivery.count({
        where: { idempotencyKey: "sequential-duplicate" },
      }),
    ).toBe(1);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
  });

  it("claims a concurrent duplicate once and makes one email attempt", async () => {
    const results = await Promise.allSettled([
      service.notify(notification("concurrent-duplicate")),
      service.notify(notification("concurrent-duplicate")),
    ]);

    expect(results.every((result) => result.status === "fulfilled")).toBe(true);
    const outcomes = results
      .filter(
        (
          result,
        ): result is PromiseFulfilledResult<
          Awaited<ReturnType<typeof service.notify>>
        > => result.status === "fulfilled",
      )
      .map((result) => result.value.status)
      .sort();
    expect(outcomes).toEqual(["DUPLICATE", "SENT"]);
    expect(
      await prisma.adminNotificationDelivery.count({
        where: { idempotencyKey: "concurrent-duplicate" },
      }),
    ).toBe(1);
    expect(mailService.sendNotificationEmail).toHaveBeenCalledTimes(1);
  });

  it("records SMTP failures without rejecting the caller", async () => {
    mailService.sendNotificationEmail.mockRejectedValueOnce(
      new Error("SMTP password=smtp-secret connection failed"),
    );

    await expect(service.notify(notification("smtp-failure"))).resolves.toEqual(
      expect.objectContaining({ status: "FAILED" }),
    );
    const delivery = await prisma.adminNotificationDelivery.findUniqueOrThrow({
      where: { idempotencyKey: "smtp-failure" },
    });
    expect(delivery.status).toBe(AdminNotificationDeliveryStatus.FAILED);
    expect(delivery.attempts).toBe(1);
    expect(delivery.lastError).toContain("[REDACTED]");
    expect(delivery.lastError).not.toContain("smtp-secret");
    expect(delivery.lastError!.length).toBeLessThanOrEqual(1000);
  });

  it("persists SKIPPED when the admin recipient is missing", async () => {
    config.ADMIN_NOTIFICATION_EMAIL = "";

    const result = await service.notify(notification("missing-recipient"));
    const delivery = await prisma.adminNotificationDelivery.findUniqueOrThrow({
      where: { idempotencyKey: "missing-recipient" },
    });

    expect(result).toEqual({
      status: "SKIPPED",
      deliveryId: delivery.id,
      reason: "NO_RECIPIENT",
    });
    expect(delivery.status).toBe(AdminNotificationDeliveryStatus.SKIPPED);
    expect(delivery.recipient).toBeNull();
    expect(delivery.attempts).toBe(0);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("persists SKIPPED when SMTP is unavailable", async () => {
    mailService.isConfigured.mockReturnValue(false);

    const result = await service.notify(notification("smtp-unavailable"));
    const delivery = await prisma.adminNotificationDelivery.findUniqueOrThrow({
      where: { idempotencyKey: "smtp-unavailable" },
    });

    expect(result).toEqual({
      status: "SKIPPED",
      deliveryId: delivery.id,
      reason: "MAIL_NOT_CONFIGURED",
    });
    expect(delivery.status).toBe(AdminNotificationDeliveryStatus.SKIPPED);
    expect(delivery.attempts).toBe(0);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });

  it("persists a controlled skip for an invalid admin recipient", async () => {
    config.ADMIN_NOTIFICATION_EMAIL = "not-an-email";

    const result = await service.notify(notification("invalid-recipient"));
    const delivery = await prisma.adminNotificationDelivery.findUniqueOrThrow({
      where: { idempotencyKey: "invalid-recipient" },
    });

    expect(result).toEqual({
      status: "SKIPPED",
      deliveryId: delivery.id,
      reason: "INVALID_RECIPIENT",
    });
    expect(delivery.status).toBe(AdminNotificationDeliveryStatus.SKIPPED);
    expect(mailService.sendNotificationEmail).not.toHaveBeenCalled();
  });
});
