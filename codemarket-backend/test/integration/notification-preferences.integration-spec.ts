import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import {
  RoleName,
  UserNotificationPreferenceCategory,
  UserNotificationType,
} from "@prisma/client";
import { Test } from "@nestjs/testing";
import { PrismaService } from "../../src/prisma/prisma.service";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { NotificationPreferenceController } from "../../src/notifications/notification-preference.controller";
import { NotificationPreferenceService } from "../../src/notifications/notification-preference.service";
import { UserEmailDeliveryService } from "../../src/notifications/user-email-delivery.service";
import { UserNotificationService } from "../../src/notifications/user-notification.service";

describe("Notification preferences (MySQL integration)", () => {
  const secret = "notification-preferences-integration-secret";
  const prisma = new PrismaService();
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let app: INestApplication;
  let baseUrl: string;
  let jwt: JwtService;
  let notifications: UserNotificationService;
  let userId: string;
  let otherUserId: string;
  let sequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret }),
      ],
      controllers: [NotificationPreferenceController],
      providers: [
        NotificationPreferenceService,
        UserEmailDeliveryService,
        UserNotificationService,
        JwtStrategy,
        JwtAuthGuard,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === "JWT_ACCESS_SECRET" ? secret : undefined,
          },
        },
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
    jwt = moduleRef.get(JwtService);
    notifications = moduleRef.get(UserNotificationService);
  });

  beforeEach(async () => {
    await prisma.userEmailDelivery.deleteMany();
    await prisma.userNotification.deleteMany();
    await prisma.userNotificationPreference.deleteMany();
    await prisma.user.deleteMany({
      where: { email: { startsWith: `notification-preferences-${runId}` } },
    });
    const role = await prisma.role.upsert({
      where: { name: RoleName.user },
      update: {},
      create: { name: RoleName.user },
    });
    sequence += 1;
    const user = await prisma.user.create({
      data: {
        email: `notification-preferences-${runId}-${sequence}@test.local`,
        username: `notification-preferences-${runId}-${sequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
    const other = await prisma.user.create({
      data: {
        email: `notification-preferences-${runId}-other-${sequence}@test.local`,
        username: `notification-preferences-${runId}-other-${sequence}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
    userId = user.id;
    otherUserId = other.id;
  });

  afterAll(async () => {
    await prisma.userEmailDelivery.deleteMany();
    await prisma.userNotificationPreference.deleteMany();
    await prisma.userNotification.deleteMany();
    await prisma.user.deleteMany({
      where: { email: { startsWith: `notification-preferences-${runId}` } },
    });
    await app.close();
    await prisma.$disconnect();
  });

  function token(id: string) {
    return jwt.sign({
      sub: id,
      email: `${id}@test.local`,
      role: RoleName.user,
    });
  }
  function request(path: string, id = userId, init: RequestInit = {}) {
    return fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token(id)}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  }

  it("requires authentication and returns effective own preferences", async () => {
    expect(
      (await fetch(`${baseUrl}/api/notifications/preferences`)).status,
    ).toBe(401);
    const response = await request("/notifications/preferences");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(
      body.preferences.some(
        (item: any) =>
          item.category === "ORDERS_AND_PAYMENTS" &&
          item.emailEnabled &&
          !item.emailCanDisable,
      ),
    ).toBe(true);
    expect(
      body.preferences.some((item: any) => item.category === "SELLER_SALES"),
    ).toBe(false);
  });

  it("validates categories, rejects mandatory updates, and isolates users", async () => {
    expect(
      (
        await request("/notifications/preferences/NOPE", userId, {
          method: "PATCH",
          body: JSON.stringify({ emailEnabled: false }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(
          `/notifications/preferences/${UserNotificationPreferenceCategory.ORDERS_AND_PAYMENTS}`,
          userId,
          { method: "PATCH", body: JSON.stringify({ emailEnabled: false }) },
        )
      ).status,
    ).toBe(400);
    const own = await request(
      `/notifications/preferences/${UserNotificationPreferenceCategory.SELLER_SALES}`,
      userId,
      { method: "PATCH", body: JSON.stringify({ emailEnabled: false }) },
    );
    expect(own.status).toBe(200);
    expect(
      await prisma.userNotificationPreference.findMany({ where: { userId } }),
    ).toHaveLength(1);
    expect(
      await prisma.userNotificationPreference.findMany({
        where: { userId: otherUserId },
      }),
    ).toHaveLength(0);
  });

  it("keeps in-app notification while suppressing optional email, then re-enables it", async () => {
    await request(
      `/notifications/preferences/${UserNotificationPreferenceCategory.SELLER_SALES}`,
      userId,
      { method: "PATCH", body: JSON.stringify({ emailEnabled: false }) },
    );
    await notifications.notify({
      userId,
      type: UserNotificationType.NEW_SALE,
      title: "Sale off",
      message: "sale",
      dedupeKey: `sale-off-${runId}`,
    });
    expect(
      await prisma.userNotification.count({
        where: { userId, type: UserNotificationType.NEW_SALE },
      }),
    ).toBe(1);
    expect(await prisma.userEmailDelivery.count({ where: { userId } })).toBe(0);
    await request(
      `/notifications/preferences/${UserNotificationPreferenceCategory.SELLER_SALES}`,
      userId,
      { method: "PATCH", body: JSON.stringify({ emailEnabled: true }) },
    );
    await notifications.notify({
      userId,
      type: UserNotificationType.NEW_SALE,
      title: "Sale on",
      message: "sale",
      dedupeKey: `sale-on-${runId}`,
    });
    expect(await prisma.userEmailDelivery.count({ where: { userId } })).toBe(1);
  });

  it("keeps mandatory delivery enabled even with a stale false row", async () => {
    await prisma.userNotificationPreference.create({
      data: {
        userId,
        category: UserNotificationPreferenceCategory.ORDERS_AND_PAYMENTS,
        emailEnabled: false,
      },
    });
    await notifications.notify({
      userId,
      type: UserNotificationType.ORDER_PAID,
      title: "Paid",
      message: "paid",
      dedupeKey: `paid-${runId}`,
    });
    expect(await prisma.userEmailDelivery.count({ where: { userId } })).toBe(1);
  });

  it("uses one preference row under concurrent updates", async () => {
    const endpoint = `/notifications/preferences/${UserNotificationPreferenceCategory.SELLER_SALES}`;
    const sameValueResponses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(endpoint, userId, {
          method: "PATCH",
          body: JSON.stringify({ emailEnabled: false }),
        }),
      ),
    );
    expect(
      sameValueResponses.every((response) => response.status === 200),
    ).toBe(true);

    const mixedResponses = await Promise.all(
      [false, true, false, true].map((emailEnabled) =>
        request(endpoint, userId, {
          method: "PATCH",
          body: JSON.stringify({ emailEnabled }),
        }),
      ),
    );
    expect(mixedResponses.every((response) => response.status === 200)).toBe(
      true,
    );
    expect(
      await prisma.userNotificationPreference.count({
        where: {
          userId,
          category: UserNotificationPreferenceCategory.SELLER_SALES,
        },
      }),
    ).toBe(1);
    const [row] = await prisma.userNotificationPreference.findMany({
      where: {
        userId,
        category: UserNotificationPreferenceCategory.SELLER_SALES,
      },
    });
    expect(typeof row.emailEnabled).toBe("boolean");

    const crossUserResponses = await Promise.all([
      request(endpoint, userId, {
        method: "PATCH",
        body: JSON.stringify({ emailEnabled: false }),
      }),
      request(endpoint, otherUserId, {
        method: "PATCH",
        body: JSON.stringify({ emailEnabled: true }),
      }),
    ]);
    expect(
      crossUserResponses.every((response) => response.status === 200),
    ).toBe(true);
    expect(
      await prisma.userNotificationPreference.count({
        where: {
          userId: otherUserId,
          category: UserNotificationPreferenceCategory.SELLER_SALES,
        },
      }),
    ).toBe(1);
  });
});
