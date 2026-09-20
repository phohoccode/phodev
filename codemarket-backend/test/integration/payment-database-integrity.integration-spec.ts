import { Prisma, RoleName } from "@prisma/client";
import { PrismaService } from "../../src/prisma/prisma.service";

describe("Payment incident database integrity guards (MySQL integration)", () => {
  const prisma = new PrismaService();

  beforeAll(async () => prisma.$connect());

  beforeEach(async () => {
    await prisma.adminNotificationDelivery.deleteMany({
      where: { idempotencyKey: { startsWith: "integrity-test:" } },
    });
    await prisma.userEmailDelivery.deleteMany({
      where: { idempotencyKey: { startsWith: "integrity-test:" } },
    });
    await prisma.user.deleteMany({
      where: { email: "integrity-test@invalid.example" },
    });
    await prisma.role.deleteMany({
      where: { description: "integrity-test" },
    });
    await prisma.maintenanceSetting.deleteMany({
      where: { key: "integrity-test" },
    });
  });

  afterAll(async () => {
    await prisma.adminNotificationDelivery.deleteMany({
      where: { idempotencyKey: { startsWith: "integrity-test:" } },
    });
    await prisma.userEmailDelivery.deleteMany({
      where: { idempotencyKey: { startsWith: "integrity-test:" } },
    });
    await prisma.user.deleteMany({
      where: { email: "integrity-test@invalid.example" },
    });
    await prisma.role.deleteMany({
      where: { description: "integrity-test" },
    });
    await prisma.maintenanceSetting.deleteMany({
      where: { key: "integrity-test" },
    });
    await prisma.$disconnect();
  });

  it("rejects email-to-boolean and email-to-role-enum writes", async () => {
    await expect(
      prisma.$executeRaw(Prisma.sql`
        INSERT INTO maintenance_settings
          (${Prisma.raw("`key`")}, enabled, mode, created_at, updated_at)
        VALUES
          ('integrity-test', ${"integrity-test@invalid.example"}, 'OFF', NOW(3), NOW(3))
      `),
    ).rejects.toBeDefined();

    await expect(
      prisma.$executeRaw(Prisma.sql`
        INSERT INTO roles
          (id, name, description, created_at, updated_at)
        VALUES
          ('integrity-test-role', ${"integrity-test@invalid.example"}, 'integrity-test', NOW(3), NOW(3))
      `),
    ).rejects.toBeDefined();

    expect(
      await prisma.maintenanceSetting.count({
        where: { key: "integrity-test" },
      }),
    ).toBe(0);
    expect(
      await prisma.role.count({ where: { description: "integrity-test" } }),
    ).toBe(0);
  });

  it("rejects CUID-to-int and integer-to-delivery-enum writes", async () => {
    const role = await prisma.role.upsert({
      where: { name: RoleName.user },
      update: {},
      create: { name: RoleName.user },
    });
    const user = await prisma.user.create({
      data: {
        email: "integrity-test@invalid.example",
        roleId: role.id,
      },
    });

    await expect(
      prisma.$executeRaw(Prisma.sql`
        INSERT INTO user_email_deliveries
          (id, user_id, type, idempotency_key, status, attempts, next_attempt_at, created_at, updated_at)
        VALUES
          ('integrity-test-email', ${user.id}, 'ORDER_PAID', 'integrity-test:email', 'PENDING', ${"cmpzcq0bp0001il2dqntd1w8v"}, NOW(3), NOW(3), NOW(3))
      `),
    ).rejects.toBeDefined();

    await expect(
      prisma.$executeRaw(Prisma.sql`
        INSERT INTO admin_notification_deliveries
          (id, event_type, entity_id, idempotency_key, subject, status, attempts, next_attempt_at, created_at, updated_at)
        VALUES
          ('integrity-test-admin', 'PAYMENT_INCIDENT', 'integrity-test', 'integrity-test:admin', 'Integrity test', ${0}, 0, NOW(3), NOW(3), NOW(3))
      `),
    ).rejects.toBeDefined();

    expect(
      await prisma.userEmailDelivery.count({
        where: { idempotencyKey: "integrity-test:email" },
      }),
    ).toBe(0);
    expect(
      await prisma.adminNotificationDelivery.count({
        where: { idempotencyKey: "integrity-test:admin" },
      }),
    ).toBe(0);
  });
});
