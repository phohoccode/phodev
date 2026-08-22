import {
  BadRequestException,
  Controller,
  Get,
  Post,
  UseGuards,
  ValidationPipe,
  type INestApplication,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { RoleName } from "@prisma/client";
import { AuthController } from "../../src/auth/auth.controller";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { Roles } from "../../src/common/decorators/roles.decorator";
import { HttpExceptionFilter } from "../../src/common/filters/http-exception.filter";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { HealthController } from "../../src/health/health.controller";
import { HealthService } from "../../src/health/health.service";
import { ALLOW_DURING_MAINTENANCE_KEY } from "../../src/maintenance/allow-during-maintenance.decorator";
import {
  MaintenanceAdminController,
  SystemStatusController,
} from "../../src/maintenance/maintenance.controller";
import { MaintenanceGuard } from "../../src/maintenance/maintenance.guard";
import { MaintenanceService } from "../../src/maintenance/maintenance.service";
import { PaymentsController } from "../../src/payments/payments.controller";
import { PaymentsService } from "../../src/payments/payments.service";
import { PrismaService } from "../../src/prisma/prisma.service";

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
}

describe("Maintenance mode (MySQL integration)", () => {
  const jwtSecret = "maintenance-integration-secret";
  const prisma = new PrismaService();
  const actorIds: string[] = [];
  const paymentsService = {
    createPayosPayment: jest.fn(),
    handlePayosWebhook: jest.fn(),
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
        message: null,
        startsAt: null,
        endsAt: null,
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
    }

    const disabled = await setMaintenance(false);
    expect(disabled.status).toBe(200);
    expect((await fetch(`${baseUrl}/api/products`)).status).toBe(200);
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
  });
});
