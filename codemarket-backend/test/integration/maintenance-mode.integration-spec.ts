import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Head,
  Options,
  Patch,
  Post,
  Put,
  UseGuards,
  ValidationPipe,
  type INestApplication,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { MaintenanceMode, MaintenanceScope, RoleName } from "@prisma/client";
import { AuthController } from "../../src/auth/auth.controller";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { CartController } from "../../src/cart/cart.controller";
import { ChatController } from "../../src/chat/chat.controller";
import { Roles } from "../../src/common/decorators/roles.decorator";
import { HttpExceptionFilter } from "../../src/common/filters/http-exception.filter";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { HealthController } from "../../src/health/health.controller";
import { HealthService } from "../../src/health/health.service";
import { ALLOW_DURING_READ_ONLY_KEY } from "../../src/maintenance/allow-during-read-only.decorator";
import { ALLOW_DURING_MAINTENANCE_KEY } from "../../src/maintenance/allow-during-maintenance.decorator";
import {
  MaintenanceAdminController,
  SystemStatusController,
} from "../../src/maintenance/maintenance.controller";
import { MaintenanceGuard } from "../../src/maintenance/maintenance.guard";
import {
  MAINTENANCE_SCOPES_KEY,
  MaintenanceScopes,
} from "../../src/maintenance/maintenance-scope.decorator";
import { MaintenanceService } from "../../src/maintenance/maintenance.service";
import type { ConfiguredMaintenanceState } from "../../src/maintenance/maintenance.types";
import { DownloadsController } from "../../src/downloads/downloads.controller";
import { OrdersController } from "../../src/orders/orders.controller";
import { PaymentsController } from "../../src/payments/payments.controller";
import { PaymentsService } from "../../src/payments/payments.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { ReportsController } from "../../src/reports/reports.controller";
import { ReviewsController } from "../../src/reviews/reviews.controller";
import { SellerController } from "../../src/seller/seller.controller";
import { WalletController } from "../../src/wallet/wallet.controller";

@Controller()
class MaintenanceProbeController {
  @Get("products")
  products() {
    return { kind: "public" };
  }

  @Get("orders")
  @Roles(RoleName.user, RoleName.admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  orders() {
    return { kind: "buyer" };
  }

  @Post("seller/products")
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  sellerProducts() {
    return { kind: "seller" };
  }

  @Get("admin/probe")
  @Roles(RoleName.admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  adminProbe() {
    return { kind: "admin" };
  }

  @Post("advanced/checkout")
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  checkoutProbe() {
    return { scope: MaintenanceScope.CHECKOUT };
  }

  @Post("advanced/chat")
  @MaintenanceScopes(MaintenanceScope.CHAT)
  chatProbe() {
    return { scope: MaintenanceScope.CHAT };
  }

  @Post("advanced/unscoped")
  unscopedMutationProbe() {
    return { scope: null };
  }

  @Get("advanced/download")
  @MaintenanceScopes(MaintenanceScope.DOWNLOADS)
  downloadProbe() {
    return { scope: MaintenanceScope.DOWNLOADS };
  }

  @Put("maintenance-methods/put")
  putProbe() {
    return { method: "PUT" };
  }

  @Patch("maintenance-methods/patch")
  patchProbe() {
    return { method: "PATCH" };
  }

  @Delete("maintenance-methods/delete")
  deleteProbe() {
    return { method: "DELETE" };
  }

  @Options("maintenance-methods/options")
  optionsProbe() {
    return { method: "OPTIONS" };
  }

  @Head("maintenance-methods/head")
  headProbe() {
    return;
  }
}

describe("Maintenance mode (MySQL integration)", () => {
  const jwtSecret = "maintenance-integration-secret";
  const prisma = new PrismaService();
  const actorIds: string[] = [];
  const paymentsService = {
    createPayosPayment: jest.fn(),
    handlePayosWebhook: jest.fn(),
    getOrderPaymentStatus: jest.fn(),
  };
  const healthService = {
    health: jest.fn().mockResolvedValue({ status: "ok" }),
    live: jest.fn().mockReturnValue({ status: "ok" }),
    ready: jest.fn().mockResolvedValue({ status: "ok" }),
  };
  let app: INestApplication;
  let baseUrl: string;
  let jwtService: JwtService;
  let maintenanceService: MaintenanceService;
  let adminId: string;
  let sellerId: string;
  let userId: string;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [
        MaintenanceProbeController,
        MaintenanceAdminController,
        SystemStatusController,
        PaymentsController,
        HealthController,
      ],
      providers: [
        MaintenanceService,
        MaintenanceGuard,
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: APP_GUARD, useClass: MaintenanceGuard },
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === "JWT_ACCESS_SECRET") return jwtSecret;
              if (key === "MAINTENANCE_CACHE_TTL_MS") return "3000";
              return undefined;
            },
          },
        },
        { provide: PaymentsService, useValue: paymentsService },
        { provide: HealthService, useValue: healthService },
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
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.listen(0);

    baseUrl = await app.getUrl();
    jwtService = moduleRef.get(JwtService);
    maintenanceService = moduleRef.get(MaintenanceService);
    adminId = await createUser(RoleName.admin);
    sellerId = await createUser(RoleName.seller);
    userId = await createUser(RoleName.user);
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    await prisma.auditLog.deleteMany({
      where: { entityType: "maintenance_setting" },
    });
    await prisma.maintenanceSetting.deleteMany();
    maintenanceService.invalidateCache();
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { entityType: "maintenance_setting" },
    });
    await prisma.maintenanceSetting.deleteMany();
    await prisma.user.deleteMany({ where: { id: { in: actorIds } } });
    await app.close();
  });

  async function createUser(roleName: RoleName) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName },
    });
    const nonce = `${Date.now()}-${actorIds.length}`;
    const user = await prisma.user.create({
      data: {
        email: `${roleName}-${nonce}@maintenance.test`,
        username: `${roleName}-${nonce}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
    actorIds.push(user.id);
    return user.id;
  }

  function tokenFor(id: string) {
    return jwtService.sign({ sub: id });
  }

  function headersFor(id: string) {
    return {
      Authorization: `Bearer ${tokenFor(id)}`,
      "Content-Type": "application/json",
    };
  }

  async function setMaintenance(
    enabled: boolean,
    extra: Record<string, unknown> = {},
  ) {
    return fetch(`${baseUrl}/api/admin/system/maintenance`, {
      method: "PUT",
      headers: headersFor(adminId),
      body: JSON.stringify({ enabled, ...extra }),
    });
  }

  it("defaults to OFF when the singleton row is missing", async () => {
    const status = await fetch(`${baseUrl}/api/system/status`);
    const body = await status.json();

    expect(status.status).toBe(200);
    expect(body).toEqual({
      maintenance: {
        enabled: false,
        active: false,
        mode: MaintenanceMode.OFF,
        configuredMode: MaintenanceMode.OFF,
        state: "OFF",
        message: null,
        startsAt: null,
        endsAt: null,
        blockedScopes: [],
        nextTransitionAt: null,
      },
    });
    expect(body.maintenance).not.toHaveProperty("key");
    expect(body.maintenance).not.toHaveProperty("updatedAt");
  });

  it("allows public, buyer, seller, admin and status routes while OFF", async () => {
    const [publicResult, buyerResult, sellerResult, adminResult, statusResult] =
      await Promise.all([
        fetch(`${baseUrl}/api/products`),
        fetch(`${baseUrl}/api/orders`, { headers: headersFor(userId) }),
        fetch(`${baseUrl}/api/seller/products`, {
          method: "POST",
          headers: headersFor(sellerId),
        }),
        fetch(`${baseUrl}/api/admin/probe`, { headers: headersFor(adminId) }),
        fetch(`${baseUrl}/api/system/status`),
      ]);

    expect(publicResult.status).toBe(200);
    expect(buyerResult.status).toBe(200);
    expect(sellerResult.status).toBe(201);
    expect(adminResult.status).toBe(200);
    expect(statusResult.status).toBe(200);
  });

  it("blocks direct public, buyer, seller and payment-create APIs immediately while ON", async () => {
    const enabled = await setMaintenance(true, {
      message: "  Hệ thống đang nâng cấp.  ",
      endsAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(enabled.status).toBe(200);

    const requests = [
      fetch(`${baseUrl}/api/products`, {
        headers: { "x-role": "admin" },
      }),
      fetch(`${baseUrl}/api/orders`, { headers: headersFor(userId) }),
      fetch(`${baseUrl}/api/seller/products`, {
        method: "POST",
        headers: headersFor(sellerId),
      }),
      fetch(`${baseUrl}/api/payments/payos/create`, {
        method: "POST",
        headers: headersFor(userId),
        body: JSON.stringify({}),
      }),
    ];

    for (const result of await Promise.all(requests)) {
      const body = await result.json();
      expect(result.status).toBe(503);
      expect(body.code).toBe("MAINTENANCE_MODE");
      expect(body.message).toBe("Hệ thống đang nâng cấp.");
      expect(result.headers.get("retry-after")).toMatch(/^\d+$/);
    }

    const disabled = await setMaintenance(false);
    expect(disabled.status).toBe(200);
    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(200);
  });

  it("cannot be bypassed by fake headers, query parameters or HTTP methods", async () => {
    await setMaintenance(true);

    for (const url of [
      `${baseUrl}/api/products?maintenance=false`,
      `${baseUrl}/api/products?admin=true`,
      `${baseUrl}/api/products?skipMaintenance=true`,
    ]) {
      const response = await fetch(url, {
        headers: {
          "x-admin": "true",
          "x-role": "admin",
          "x-maintenance-bypass": "true",
        },
      });
      expect(response.status).toBe(503);
      expect((await response.json()).code).toBe("MAINTENANCE_MODE");
    }

    for (const [method, path] of [
      ["PUT", "put"],
      ["PATCH", "patch"],
      ["DELETE", "delete"],
    ]) {
      const response = await fetch(
        `${baseUrl}/api/maintenance-methods/${path}`,
        { method },
      );
      expect(response.status).toBe(503);
      expect((await response.json()).code).toBe("MAINTENANCE_MODE");
    }

    expect(
      (
        await fetch(`${baseUrl}/api/maintenance-methods/head`, {
          method: "HEAD",
        })
      ).status,
    ).toBe(503);
    expect(
      (
        await fetch(`${baseUrl}/api/maintenance-methods/options`, {
          method: "OPTIONS",
        })
      ).status,
    ).not.toBe(503);
  });

  it("keeps Admin operations available without weakening JWT or role checks", async () => {
    await setMaintenance(true);

    expect(
      (
        await fetch(`${baseUrl}/api/admin/probe`, {
          headers: headersFor(adminId),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/admin/probe`, {
          headers: headersFor(userId),
        })
      ).status,
    ).toBe(403);
    expect((await fetch(`${baseUrl}/api/admin/probe`)).status).toBe(401);

    const getAsAdmin = await fetch(`${baseUrl}/api/admin/system/maintenance`, {
      headers: headersFor(adminId),
    });
    expect(getAsAdmin.status).toBe(200);
    expect(getAsAdmin.headers.get("cache-control")).toBe("no-store");

    const userToggle = await fetch(`${baseUrl}/api/admin/system/maintenance`, {
      method: "PUT",
      headers: headersFor(userId),
      body: JSON.stringify({ enabled: false }),
    });
    expect(userToggle.status).toBe(403);

    const sellerToggle = await fetch(
      `${baseUrl}/api/admin/system/maintenance`,
      {
        method: "PUT",
        headers: headersFor(sellerId),
        body: JSON.stringify({ enabled: false }),
      },
    );
    expect(sellerToggle.status).toBe(403);

    const anonymousToggle = await fetch(
      `${baseUrl}/api/admin/system/maintenance`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      },
    );
    expect(anonymousToggle.status).toBe(401);

    expect((await setMaintenance(false)).status).toBe(200);
  });

  it("whitelists status, health and PayOS webhook but preserves webhook validation", async () => {
    await setMaintenance(true);
    paymentsService.handlePayosWebhook
      .mockRejectedValueOnce(new BadRequestException("Invalid webhook"))
      .mockResolvedValueOnce({ verified: true });

    const invalidWebhook = await fetch(
      `${baseUrl}/api/payments/payos/webhook`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invalid: true }),
      },
    );
    expect(invalidWebhook.status).toBe(400);

    const validWebhook = await fetch(`${baseUrl}/api/payments/payos/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signature: "mock-valid" }),
    });
    expect(validWebhook.status).toBe(200);
    expect(await validWebhook.json()).toEqual({ verified: true });
    expect(paymentsService.handlePayosWebhook).toHaveBeenCalledTimes(2);

    for (const path of [
      "system/status",
      "health",
      "health/live",
      "health/ready",
    ]) {
      expect((await fetch(`${baseUrl}/api/${path}`)).status).toBe(200);
    }
  });

  it("allows the owned payment status callback without bypassing authentication", async () => {
    await setMaintenance(true);
    paymentsService.getOrderPaymentStatus.mockResolvedValueOnce({
      orderId: "order-before-maintenance",
      status: "paid",
    });

    const anonymous = await fetch(
      `${baseUrl}/api/payments/orders/order-before-maintenance/status`,
    );
    expect(anonymous.status).toBe(401);

    const authenticated = await fetch(
      `${baseUrl}/api/payments/orders/order-before-maintenance/status`,
      { headers: headersFor(userId) },
    );
    expect(authenticated.status).toBe(200);
    expect(await authenticated.json()).toMatchObject({
      orderId: "order-before-maintenance",
      status: "paid",
    });
    expect(paymentsService.getOrderPaymentStatus).toHaveBeenCalledWith(
      userId,
      RoleName.user,
      "order-before-maintenance",
    );
  });

  it("resolves schedule boundaries in UTC without a cron job", () => {
    const configured: ConfiguredMaintenanceState = {
      mode: MaintenanceMode.HARD,
      message: "Scheduled",
      startsAt: "2026-08-23T10:00:00.000Z",
      endsAt: "2026-08-23T11:00:00.000Z",
      blockedScopes: [],
    };

    expect(
      maintenanceService.resolveEffectiveState(
        configured,
        new Date("2026-08-23T09:59:59.999Z"),
      ),
    ).toMatchObject({
      active: false,
      mode: MaintenanceMode.OFF,
      configuredMode: MaintenanceMode.HARD,
      state: "SCHEDULED_NOT_STARTED",
      nextTransitionAt: configured.startsAt,
    });
    expect(
      maintenanceService.resolveEffectiveState(
        configured,
        new Date("2026-08-23T10:00:00.000Z"),
      ),
    ).toMatchObject({
      active: true,
      mode: MaintenanceMode.HARD,
      state: "ACTIVE_HARD",
    });
    expect(
      maintenanceService.resolveEffectiveState(
        configured,
        new Date("2026-08-23T10:59:59.999Z"),
      ),
    ).toMatchObject({ active: true, mode: MaintenanceMode.HARD });
    expect(
      maintenanceService.resolveEffectiveState(
        configured,
        new Date("2026-08-23T11:00:00.000Z"),
      ),
    ).toMatchObject({
      active: false,
      mode: MaintenanceMode.OFF,
      configuredMode: MaintenanceMode.HARD,
      state: "SCHEDULE_EXPIRED",
    });
  });

  it("keeps future schedules inactive and cancels them authoritatively", async () => {
    const startsAt = new Date(Date.now() + 60_000).toISOString();
    const endsAt = new Date(Date.now() + 120_000).toISOString();
    const scheduled = await setMaintenance(true, {
      mode: MaintenanceMode.HARD,
      startsAt,
      endsAt,
    });
    expect(scheduled.status).toBe(200);
    expect(await scheduled.json()).toMatchObject({
      active: false,
      mode: MaintenanceMode.OFF,
      configuredMode: MaintenanceMode.HARD,
      state: "SCHEDULED_NOT_STARTED",
    });
    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(200);

    const cancelled = await setMaintenance(false, {
      mode: MaintenanceMode.OFF,
    });
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({
      active: false,
      mode: MaintenanceMode.OFF,
      configuredMode: MaintenanceMode.OFF,
      startsAt: null,
      endsAt: null,
    });
  });

  it("expires historical schedules instead of reactivating them", async () => {
    const response = await setMaintenance(true, {
      mode: MaintenanceMode.HARD,
      startsAt: new Date(Date.now() - 120_000).toISOString(),
      endsAt: new Date(Date.now() - 60_000).toISOString(),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      active: false,
      mode: MaintenanceMode.OFF,
      configuredMode: MaintenanceMode.HARD,
      state: "SCHEDULE_EXPIRED",
    });
    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(200);
  });

  it("allows reads and recovery paths but blocks business writes in READ_ONLY", async () => {
    expect(
      (
        await setMaintenance(true, {
          mode: MaintenanceMode.READ_ONLY,
          message: "Read only",
        })
      ).status,
    ).toBe(200);

    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/orders`, {
          headers: headersFor(userId),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/admin/probe`, {
          headers: headersFor(adminId),
        })
      ).status,
    ).toBe(200);

    for (const [path, options] of [
      ["advanced/unscoped", { method: "POST" }],
      [
        "seller/products",
        { method: "POST", headers: headersFor(sellerId) },
      ],
      [
        "payments/payos/create",
        {
          method: "POST",
          headers: headersFor(userId),
          body: JSON.stringify({}),
        },
      ],
    ] as const) {
      const result = await fetch(`${baseUrl}/api/${path}`, options);
      expect(result.status).toBe(503);
      expect(await result.json()).toMatchObject({
        code: "MAINTENANCE_MODE",
        maintenance: { mode: MaintenanceMode.READ_ONLY },
      });
    }

    paymentsService.handlePayosWebhook.mockResolvedValueOnce({ verified: true });
    expect(
      (
        await fetch(`${baseUrl}/api/payments/payos/webhook`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ signature: "mock-valid" }),
        })
      ).status,
    ).toBe(200);
  });

  it("blocks only configured scopes in PARTIAL mode", async () => {
    expect(
      (
        await setMaintenance(true, {
          mode: MaintenanceMode.PARTIAL,
          blockedScopes: [MaintenanceScope.CHECKOUT],
        })
      ).status,
    ).toBe(200);

    const blockedCheckout = await fetch(
      `${baseUrl}/api/advanced/checkout`,
      { method: "POST" },
    );
    expect(blockedCheckout.status).toBe(503);
    expect(await blockedCheckout.json()).toMatchObject({
      maintenance: {
        mode: MaintenanceMode.PARTIAL,
        scope: MaintenanceScope.CHECKOUT,
      },
    });
    expect(
      (
        await fetch(`${baseUrl}/api/payments/payos/create`, {
          method: "POST",
          headers: headersFor(userId),
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(503);
    expect(
      (
        await fetch(`${baseUrl}/api/advanced/chat`, { method: "POST" })
      ).status,
    ).toBe(201);
    expect(
      (
        await fetch(`${baseUrl}/api/advanced/unscoped`, { method: "POST" })
      ).status,
    ).toBe(201);
    expect(
      (await fetch(`${baseUrl}/api/advanced/download`)).status,
    ).toBe(200);

    expect(
      (
        await setMaintenance(true, {
          mode: MaintenanceMode.PARTIAL,
          blockedScopes: [
            MaintenanceScope.CHECKOUT,
            MaintenanceScope.CHAT,
            MaintenanceScope.DOWNLOADS,
          ],
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/advanced/chat`, { method: "POST" })
      ).status,
    ).toBe(503);
    expect(
      (await fetch(`${baseUrl}/api/advanced/download`)).status,
    ).toBe(503);
  });

  it("rejects invalid advanced maintenance configurations", async () => {
    for (const body of [
      {
        enabled: true,
        mode: MaintenanceMode.PARTIAL,
        blockedScopes: [],
      },
      {
        enabled: true,
        mode: MaintenanceMode.PARTIAL,
        blockedScopes: ["UNKNOWN_SCOPE"],
      },
      { enabled: false, mode: MaintenanceMode.HARD },
    ]) {
      const response = await fetch(
        `${baseUrl}/api/admin/system/maintenance`,
        {
          method: "PUT",
          headers: headersFor(adminId),
          body: JSON.stringify(body),
        },
      );
      expect(response.status).toBe(400);
    }
  });

  it("switches HARD to READ_ONLY to OFF without stale same-instance state", async () => {
    expect(
      (
        await setMaintenance(true, { mode: MaintenanceMode.HARD })
      ).status,
    ).toBe(200);
    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(503);

    expect(
      (
        await setMaintenance(true, { mode: MaintenanceMode.READ_ONLY })
      ).status,
    ).toBe(200);
    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/advanced/unscoped`, { method: "POST" })
      ).status,
    ).toBe(503);

    expect(
      (
        await setMaintenance(false, { mode: MaintenanceMode.OFF })
      ).status,
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/advanced/unscoped`, { method: "POST" })
      ).status,
    ).toBe(201);
  });

  it("persists state, validates dates, normalizes message and avoids duplicate audit noise", async () => {
    const badRange = await setMaintenance(true, {
      startsAt: "2026-08-23T10:00:00.000Z",
      endsAt: "2026-08-23T09:00:00.000Z",
    });
    expect(badRange.status).toBe(400);

    const first = await setMaintenance(true, { message: "   " });
    expect(first.status).toBe(200);
    expect((await first.json()).message).toBeNull();

    const recreatedService = new MaintenanceService(
      prisma,
      new ConfigService({ MAINTENANCE_CACHE_TTL_MS: "3000" }),
    );
    expect((await recreatedService.getStatus()).enabled).toBe(true);

    expect((await setMaintenance(true, { message: "" })).status).toBe(200);
    expect(
      await prisma.auditLog.count({
        where: { entityType: "maintenance_setting" },
      }),
    ).toBe(1);

    expect((await setMaintenance(false)).status).toBe(200);
    expect(
      await prisma.auditLog.count({
        where: { entityType: "maintenance_setting" },
      }),
    ).toBe(2);
  });

  it("uses the short cache and fails open if the maintenance read fails", async () => {
    const findUnique = jest.spyOn(prisma.maintenanceSetting, "findUnique");
    maintenanceService.invalidateCache();
    await maintenanceService.getStatus();
    await maintenanceService.getStatus();
    expect(findUnique).toHaveBeenCalledTimes(1);
    findUnique.mockRestore();

    const getStatus = jest
      .spyOn(maintenanceService, "getStatus")
      .mockRejectedValueOnce(new Error("database unavailable"));
    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(200);
    getStatus.mockRestore();
  });

  it("keeps per-instance cache stale only until the configured TTL", async () => {
    const config = {
      get: (key: string) =>
        key === "MAINTENANCE_CACHE_TTL_MS" ? "30" : undefined,
    } as ConfigService;
    const firstInstance = new MaintenanceService(prisma, config);
    const secondInstance = new MaintenanceService(prisma, config);
    const now = 1_000_000;
    const clock = jest.spyOn(Date, "now").mockReturnValue(now);
    try {
      expect((await firstInstance.getStatus()).enabled).toBe(false);
      expect((await secondInstance.getStatus()).enabled).toBe(false);

      await firstInstance.enable(adminId);
      expect((await secondInstance.getStatus()).enabled).toBe(false);
      clock.mockReturnValue(now + 31);
      expect((await secondInstance.getStatus()).enabled).toBe(true);

      await firstInstance.disable(adminId);
      expect((await secondInstance.getStatus()).enabled).toBe(true);
      clock.mockReturnValue(now + 62);
      expect((await secondInstance.getStatus()).enabled).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  it("marks only the required auth recovery routes as maintenance-safe", () => {
    for (const method of [
      "login",
      "logout",
      "refresh",
      "getMe",
      "google",
      "googleCallback",
    ] as const) {
      expect(
        Reflect.getMetadata(
          ALLOW_DURING_MAINTENANCE_KEY,
          AuthController.prototype[method],
        ),
      ).toBe(true);
    }
    expect(
      Reflect.getMetadata(
        ALLOW_DURING_MAINTENANCE_KEY,
        AuthController.prototype.register,
      ),
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(
        ALLOW_DURING_MAINTENANCE_KEY,
        PaymentsController.prototype.getOrderPaymentStatus,
      ),
    ).toBe(true);
  });

  it("maps advanced scopes onto the real business endpoints", () => {
    for (const [target, scopes] of [
      [OrdersController.prototype.createOrder, [MaintenanceScope.CHECKOUT]],
      [CartController.prototype.addItem, [MaintenanceScope.CHECKOUT]],
      [
        PaymentsController.prototype.createPayosPayment,
        [MaintenanceScope.CHECKOUT],
      ],
      [
        ChatController.prototype.sendMessage,
        [MaintenanceScope.CHAT, MaintenanceScope.UPLOADS],
      ],
      [
        SellerController.prototype.updateProduct,
        [MaintenanceScope.SELLER_OPERATIONS, MaintenanceScope.UPLOADS],
      ],
      [
        WalletController.prototype.createSellerPayout,
        [MaintenanceScope.SELLER_OPERATIONS],
      ],
      [
        ReviewsController.prototype.create,
        [MaintenanceScope.REVIEWS_REPORTS],
      ],
      [
        ReportsController.prototype.create,
        [MaintenanceScope.REVIEWS_REPORTS, MaintenanceScope.UPLOADS],
      ],
      [
        DownloadsController.prototype.downloadFile,
        [MaintenanceScope.DOWNLOADS],
      ],
    ] as const) {
      expect(Reflect.getMetadata(MAINTENANCE_SCOPES_KEY, target)).toEqual(
        scopes,
      );
    }

    for (const target of [
      AuthController.prototype.forgotPassword,
      AuthController.prototype.resetPassword,
      AuthController.prototype.verifyEmail,
      AuthController.prototype.resendVerificationEmail,
    ]) {
      expect(Reflect.getMetadata(ALLOW_DURING_READ_ONLY_KEY, target)).toBe(
        true,
      );
    }
  });
});
