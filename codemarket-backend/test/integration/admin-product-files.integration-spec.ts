import {
  NotFoundException,
  ValidationPipe,
  type INestApplication,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { RoleName, UserStatus } from "@prisma/client";
import { Readable } from "node:stream";
import { AdminController } from "../../src/admin/admin.controller";
import { AdminService } from "../../src/admin/admin.service";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { PrismaService } from "../../src/prisma/prisma.service";

describe("Admin product file HTTP access", () => {
  const jwtSecret = "admin-product-files-integration-secret";
  const productFilesResult = {
    product: {
      id: "product-1",
      title: "Source Product",
      slug: "source-product",
      status: "approved",
      seller: { id: "seller-1", shopName: "PhoDev", slug: "phodev" },
    },
    currentSource: {
      id: "file-1",
      productId: "product-1",
      originalName: "source.zip",
      version: "1.0.0",
      isCurrent: true,
    },
    versions: [],
  };
  const adminService = {
    productFiles: jest.fn().mockResolvedValue(productFilesResult),
    productFileSummary: jest.fn().mockResolvedValue({
      product: productFilesResult.product,
      currentSource: productFilesResult.currentSource,
    }),
    productVersionHistory: jest.fn().mockResolvedValue({
      items: [],
      nextCursor: null,
      hasMore: false,
    }),
    productFileInventory: jest.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    }),
    prepareProductFileDownload: jest.fn().mockResolvedValue({
      stream: Readable.from(Buffer.from("archive")),
      fileName: "source.zip",
      mimeType: "application/zip",
      size: 7,
    }),
  };
  const prisma = {
    user: {
      findFirst: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          id: where.id,
          email: `${where.id}@example.com`,
          status: UserStatus.active,
          role: {
            name:
              where.id === "admin-1"
                ? RoleName.admin
                : where.id === "seller-1"
                  ? RoleName.seller
                  : RoleName.user,
          },
        }),
      ),
    },
  };
  let app: INestApplication;
  let baseUrl: string;
  let jwtService: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [AdminController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: AdminService, useValue: adminService },
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === "JWT_ACCESS_SECRET" ? jwtSecret : undefined,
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
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    adminService.productFiles.mockResolvedValue(productFilesResult);
    adminService.productVersionHistory.mockResolvedValue({
      items: [],
      nextCursor: null,
      hasMore: false,
    });
    adminService.prepareProductFileDownload.mockResolvedValue({
      stream: Readable.from(Buffer.from("archive")),
      fileName: "source.zip",
      mimeType: "application/zip",
      size: 7,
    });
  });

  function token(sub: "admin-1" | "buyer-1" | "seller-1") {
    return jwtService.sign({
      sub,
      email: `${sub}@example.com`,
      role:
        sub === "admin-1"
          ? RoleName.admin
          : sub === "seller-1"
            ? RoleName.seller
            : RoleName.user,
    });
  }

  it("allows Admin metadata inspection without exposing private R2 fields", async () => {
    const response = await fetch(
      `${baseUrl}/api/admin/products/product-1/files`,
      { headers: { Authorization: `Bearer ${token("admin-1")}` } },
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.currentSource).toMatchObject({ id: "file-1" });
    expect(body).toHaveProperty("versions");
    expect(body).not.toHaveProperty("storageKey");
    expect(JSON.stringify(body)).not.toContain("storageKey");
    expect(JSON.stringify(body)).not.toContain("bucket");
  });

  it("serves current metadata separately from cursor history", async () => {
    const currentResponse = await fetch(
      `${baseUrl}/api/admin/products/product-1/files/current`,
      { headers: { Authorization: `Bearer ${token("admin-1")}` } },
    );
    expect(currentResponse.status).toBe(200);
    await expect(currentResponse.json()).resolves.toEqual({
      product: productFilesResult.product,
      currentSource: productFilesResult.currentSource,
    });

    const historyResponse = await fetch(
      `${baseUrl}/api/admin/products/product-1/versions?cursor=opaque&limit=10`,
      { headers: { Authorization: `Bearer ${token("admin-1")}` } },
    );
    expect(historyResponse.status).toBe(200);
    await expect(historyResponse.json()).resolves.toEqual({
      items: [],
      nextCursor: null,
      hasMore: false,
    });
    expect(adminService.productVersionHistory).toHaveBeenCalledWith(
      "product-1",
      expect.objectContaining({ cursor: "opaque", limit: 10 }),
    );
  });

  it("denies a non-admin before calling the product file service", async () => {
    const endpoint = `${baseUrl}/api/admin/products/product-1/files`;
    const anonymous = await fetch(endpoint);
    const buyer = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token("buyer-1")}` },
    });
    const seller = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token("seller-1")}` },
    });

    expect(anonymous.status).toBe(401);
    expect(buyer.status).toBe(403);
    expect(seller.status).toBe(403);
    expect(adminService.productFiles).not.toHaveBeenCalled();
  });

  it("applies pagination defaults and rejects a limit above the maximum", async () => {
    const response = await fetch(
      `${baseUrl}/api/admin/products/product-1/versions`,
      { headers: { Authorization: `Bearer ${token("admin-1")}` } },
    );
    expect(response.status).toBe(200);
    expect(adminService.productVersionHistory).toHaveBeenCalledWith(
      "product-1",
      expect.objectContaining({ limit: 10 }),
    );

    const invalid = await fetch(
      `${baseUrl}/api/admin/products/product-1/versions?limit=51`,
      { headers: { Authorization: `Bearer ${token("admin-1")}` } },
    );
    expect(invalid.status).toBe(400);
  });

  it("returns controlled missing-product and missing-source responses", async () => {
    adminService.productFiles.mockRejectedValueOnce(
      new NotFoundException("Không tìm thấy sản phẩm."),
    );
    const missing = await fetch(`${baseUrl}/api/admin/products/missing/files`, {
      headers: { Authorization: `Bearer ${token("admin-1")}` },
    });
    expect(missing.status).toBe(404);

    adminService.productFiles.mockResolvedValueOnce({
      ...productFilesResult,
      currentSource: null,
    });
    const noSource = await fetch(
      `${baseUrl}/api/admin/products/product-1/files`,
      { headers: { Authorization: `Bearer ${token("admin-1")}` } },
    );
    expect(noSource.status).toBe(200);
    await expect(noSource.json()).resolves.toMatchObject({
      currentSource: null,
    });
  });

  it("streams an Admin download with safe attachment headers", async () => {
    const response = await fetch(
      `${baseUrl}/api/admin/products/product-1/files/file-1/download`,
      { headers: { Authorization: `Bearer ${token("admin-1")}` } },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/zip");
    expect(response.headers.get("content-length")).toBe("7");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("archive");
  });
});
