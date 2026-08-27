import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { RoleName, UserNotificationType } from "@prisma/client";
import { Test } from "@nestjs/testing";
import { PrismaService } from "../../src/prisma/prisma.service";
import { UserNotificationController } from "../../src/notifications/user-notification.controller";
import { UserNotificationService } from "../../src/notifications/user-notification.service";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { ConfigService } from "@nestjs/config";

describe("User notifications (MySQL integration)", () => {
  const jwtSecret = "user-notifications-integration-secret";
  const prisma = new PrismaService();
  let app: INestApplication;
  let baseUrl: string;
  let jwt: JwtService;
  let notifications: UserNotificationService;
  let userId: string;
  let otherUserId: string;
  let sequence = 0;
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [UserNotificationController],
      providers: [
        UserNotificationService,
        JwtStrategy,
        JwtAuthGuard,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: { get: (key: string) => (key === "JWT_ACCESS_SECRET" ? jwtSecret : undefined) },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.listen(0);
    baseUrl = await app.getUrl();
    jwt = moduleRef.get(JwtService);
    notifications = moduleRef.get(UserNotificationService);
  });

  beforeEach(async () => {
    await prisma.userNotification.deleteMany();
    await prisma.user.deleteMany({ where: { email: { startsWith: `user-notifications-${runId}` } } });
    const role = await prisma.role.upsert({ where: { name: RoleName.user }, update: {}, create: { name: RoleName.user } });
    sequence += 1;
    const user = await prisma.user.create({ data: { email: `user-notifications-${runId}-${sequence}@test.local`, username: `user-notifications-${runId}-${sequence}`, emailVerified: true, roleId: role.id } });
    const other = await prisma.user.create({ data: { email: `user-notifications-${runId}-other-${sequence}@test.local`, username: `user-notifications-${runId}-other-${sequence}`, emailVerified: true, roleId: role.id } });
    userId = user.id;
    otherUserId = other.id;
  });

  afterAll(async () => {
    await prisma.userNotification.deleteMany();
    await prisma.user.deleteMany({ where: { email: { startsWith: `user-notifications-${runId}` } } });
    await app.close();
    await prisma.$disconnect();
  });

  function tokenFor(id: string) {
    return jwt.sign({ sub: id, email: `${id}@test.local`, role: RoleName.user });
  }

  async function request(path: string, id = userId, init: RequestInit = {}) {
    return fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${tokenFor(id)}`, ...(init.headers ?? {}) },
    });
  }

  async function create(title: string, dedupeKey?: string) {
    return notifications.notify({
      userId,
      type: UserNotificationType.ORDER_PAID,
      title,
      message: `${title} message`,
      href: "/dashboard/orders/order-1",
      dedupeKey,
    });
  }

  it("lists only the current user's notifications with stable newest pagination", async () => {
    await create("old");
    await create("new");
    await notifications.notify({ userId: otherUserId, type: UserNotificationType.NEW_SALE, title: "private", message: "private" });
    const response = await request("/notifications?limit=1");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(2);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].title).toBe("new");
    expect(body.items[0].dedupeKey).toBeUndefined();
  });

  it("requires authentication and protects IDOR", async () => {
    const created = await create("private");
    const anonymous = await fetch(`${baseUrl}/api/notifications`);
    expect(anonymous.status).toBe(401);
    const response = await request(`/notifications/${created.notification.id}/read`, otherUserId, { method: "PATCH" });
    expect(response.status).toBe(404);
  });

  it("tracks unread count and supports idempotent read/read-all", async () => {
    const first = await create("first");
    await create("second");
    expect((await (await request("/notifications/unread-count")).json()).count).toBe(2);
    expect((await request(`/notifications/${first.notification.id}/read`, userId, { method: "PATCH" })).status).toBe(200);
    expect((await request(`/notifications/${first.notification.id}/read`, userId, { method: "PATCH" })).status).toBe(200);
    expect((await (await request("/notifications/unread-count")).json()).count).toBe(1);
    const all = await request("/notifications/read-all", userId, { method: "POST" });
    expect((await all.json()).updatedCount).toBe(1);
    expect((await (await request("/notifications/unread-count")).json()).count).toBe(0);
  });

  it("deduplicates sequential and concurrent notifications", async () => {
    const sequential = await create("once", "order-paid:1");
    const duplicate = await create("again", "order-paid:1");
    expect(sequential.created).toBe(true);
    expect(duplicate.created).toBe(false);
    const results = await Promise.all(Array.from({ length: 8 }, () => create("concurrent", "order-paid:2")));
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(await prisma.userNotification.count({ where: { userId, dedupeKey: "order-paid:2" } })).toBe(1);
  });

  it("rejects unsafe hrefs and supports transaction rollback/commit", async () => {
    await expect(notifications.notify({ userId, type: UserNotificationType.NEW_SALE, title: "unsafe", message: "x", href: "https://attacker.example" })).rejects.toThrow();
    await expect(notifications.notify({ userId, type: UserNotificationType.NEW_SALE, title: "unsafe", message: "x", href: "//attacker" })).rejects.toThrow();
    await expect(prisma.$transaction(async (tx) => {
      await notifications.notify({ userId, type: UserNotificationType.NEW_SALE, title: "rollback", message: "x" }, tx);
      throw new Error("rollback");
    })).rejects.toThrow("rollback");
    expect(await prisma.userNotification.count({ where: { userId, title: "rollback" } })).toBe(0);
    await prisma.$transaction(async (tx) => {
      await notifications.notify({ userId, type: UserNotificationType.NEW_SALE, title: "commit", message: "x" }, tx);
    });
    expect(await prisma.userNotification.count({ where: { userId, title: "commit" } })).toBe(1);
  });
});
