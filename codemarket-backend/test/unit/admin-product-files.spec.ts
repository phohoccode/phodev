import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ProductStatus, RoleName } from "@prisma/client";
import { Readable } from "node:stream";
import { AdminController } from "../../src/admin/admin.controller";
import { AdminService } from "../../src/admin/admin.service";
import { AdminProductFileState } from "../../src/admin/dto/admin-product-file-query.dto";
import { ROLES_KEY } from "../../src/common/decorators/roles.decorator";
import { RolesGuard } from "../../src/common/guards/roles.guard";

const source = {
  id: "file-1",
  productId: "product-1",
  originalName: "source-v1.zip",
  fileExt: ".zip",
  mimeType: "application/zip",
  size: 1024,
  version: "1.0.0",
  changelog: "Initial release",
  isActive: true,
  publishedAt: new Date("2026-09-01T08:00:00.000Z"),
  createdAt: new Date("2026-09-01T07:00:00.000Z"),
  storageDriver: "r2",
  bucket: "private-files",
  storageKey: "products/product-1/source-v1.zip",
  path: "products/product-1/source-v1.zip",
};

function createHarness() {
  const prisma = {
    product: { findUnique: jest.fn() },
    productFile: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };
  const storage = {
    streamPrivateFile: jest.fn().mockResolvedValue({
      stream: Readable.from(Buffer.from("archive")),
      contentLength: 7,
      contentType: "application/zip",
    }),
  };
  const service = new AdminService(
    prisma as never,
    {} as never,
    {} as never,
    undefined,
    undefined,
    storage as never,
  );
  return { prisma, service, storage };
}

describe("Admin product file management", () => {
  it("keeps every Admin route restricted to the admin role", () => {
    expect(Reflect.getMetadata(ROLES_KEY, AdminController)).toEqual([
      RoleName.admin,
    ]);

    const guard = new RolesGuard(new Reflector());
    const context = {
      getHandler: () => AdminController.prototype.inspectProductFiles,
      getClass: () => AdminController,
      switchToHttp: () => ({
        getRequest: () => ({ user: { id: "buyer-1", role: RoleName.user } }),
      }),
    };
    expect(guard.canActivate(context as never)).toBe(false);
  });

  it("preserves the legacy embedded versions contract without private storage fields", async () => {
    const { prisma, service } = createHarness();
    prisma.product.findUnique.mockResolvedValue({
      id: "product-1",
      title: "Source Product",
      slug: "source-product",
      status: ProductStatus.approved,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      currentProductFileId: source.id,
      category: { id: "category-1", name: "Source", slug: "source" },
      seller: { id: "seller-1", shopName: "PhoDev", slug: "phodev" },
      files: [
        source,
        { ...source, id: "file-history", version: "0.9.0", isActive: false },
      ],
    });

    const result = await service.productFiles("product-1");

    expect(result.currentSource).toMatchObject({
      id: "file-1",
      version: "1.0.0",
      isCurrent: true,
    });
    expect(result.versions).toHaveLength(2);
    expect(result.versions[1]).toMatchObject({
      id: "file-history",
      isCurrent: false,
      state: "historical",
    });
    expect(prisma.productFile.findMany).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("storageKey");
    expect(JSON.stringify(result)).not.toContain("private-files");
    expect(JSON.stringify(result)).not.toContain(source.path);
  });

  it("loads current metadata independently without loading history", async () => {
    const { prisma, service } = createHarness();
    prisma.product.findUnique.mockResolvedValue({
      id: "product-1",
      title: "Source Product",
      slug: "source-product",
      status: ProductStatus.approved,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      category: { id: "category-1", name: "Source", slug: "source" },
      seller: { id: "seller-1", shopName: "PhoDev", slug: "phodev" },
      currentProductFile: source,
    });

    const result = await service.productFileSummary("product-1");

    expect(result.currentSource).toMatchObject({ id: source.id, isCurrent: true });
    expect(result).not.toHaveProperty("versions");
    expect(prisma.productFile.findMany).not.toHaveBeenCalled();
  });

  it("returns a controlled response when the product or current source is missing", async () => {
    const { prisma, service } = createHarness();
    prisma.product.findUnique.mockResolvedValueOnce(null);
    await expect(service.productFileSummary("missing")).rejects.toBeInstanceOf(
      NotFoundException,
    );

    prisma.product.findUnique.mockResolvedValueOnce({
      id: "product-1",
      title: "Source Product",
      slug: "source-product",
      status: ProductStatus.pending,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      category: { id: "category-1", name: "Source", slug: "source" },
      seller: { id: "seller-1", shopName: "PhoDev", slug: "phodev" },
      currentProductFile: null,
    });
    await expect(service.productFileSummary("product-1")).resolves.toMatchObject({
      currentSource: null,
    });
  });

  it("paginates history deterministically and excludes the explicit current version", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.product.findUnique.mockResolvedValue({
      currentProductFileId: "file-current",
    });
    prisma.productFile.findMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, index) => ({
        ...source,
        id: `file-${10 - index}`,
        version: `0.${10 - index}.0`,
        isActive: false,
        publishedAt: new Date(`2026-08-${String(20 - index).padStart(2, "0")}T08:00:00.000Z`),
        createdAt: new Date(`2026-08-${String(20 - index).padStart(2, "0")}T07:00:00.000Z`),
      })),
    );

    const result = await service.productVersionHistory("product-1", { limit: 10 });

    expect(result).toMatchObject({
      hasMore: true,
    });
    expect(result.items).toHaveLength(10);
    expect(result.nextCursor).toEqual(expect.any(String));
    expect(result.items[0]).toMatchObject({
      id: "file-10",
      isCurrent: false,
      state: "historical",
    });
    expect(prisma.productFile.findMany).toHaveBeenCalledWith({
      where: {
        productId: "product-1",
        version: { not: null },
        deletedAt: null,
        id: { not: "file-current" },
      },
      select: expect.not.objectContaining({
        storageKey: expect.anything(),
        bucket: expect.anything(),
        path: expect.anything(),
      }),
      orderBy: [
        { publishedAt: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      take: 11,
    });
    expect(prisma.productFile.count).not.toHaveBeenCalled();
    expect(storage.streamPrivateFile).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("storageKey");
  });

  it("derives the private key from the DB and streams an Admin download", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.productFile.findFirst.mockResolvedValue(source);

    const result = await service.prepareProductFileDownload(
      "product-1",
      "file-1",
    );

    expect(prisma.productFile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "file-1",
          productId: "product-1",
        }),
      }),
    );
    expect(storage.streamPrivateFile).toHaveBeenCalledWith(source.storageKey);
    expect(result).toMatchObject({
      fileName: source.originalName,
      mimeType: source.mimeType,
      size: 7,
    });
  });

  it("rejects a file that does not belong to the requested product", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.productFile.findFirst.mockResolvedValue(null);

    await expect(
      service.prepareProductFileDownload("other-product", "file-1"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.streamPrivateFile).not.toHaveBeenCalled();
  });

  it("paginates a deterministic DB inventory without scanning R2", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.productFile.findMany.mockResolvedValue([
      {
        ...source,
        currentForProduct: { id: "product-1" },
        product: {
          id: "product-1",
          title: "Source Product",
          slug: "source-product",
          status: ProductStatus.approved,
          deletedAt: null,
          seller: { id: "seller-1", shopName: "PhoDev", slug: "phodev" },
        },
      },
    ]);
    prisma.productFile.count.mockResolvedValue(1);

    const result = await service.productFileInventory({
      q: "source",
      seller: "PhoDev",
      state: AdminProductFileState.CURRENT,
      fileType: "zip",
      productStatus: ProductStatus.approved,
      page: 1,
      limit: 20,
    });

    expect(result).toMatchObject({ total: 1, page: 1, totalPages: 1 });
    expect(result.items[0]).toMatchObject({
      id: "file-1",
      isCurrent: true,
      state: "current",
    });
    expect(prisma.productFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          fileExt: ".zip",
          currentForProduct: { isNot: null },
          OR: expect.arrayContaining([
            { originalName: { contains: "source" } },
          ]),
        }),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: 0,
        take: 20,
      }),
    );
    expect(storage.streamPrivateFile).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("storageKey");

    await service.productFileInventory({
      state: AdminProductFileState.HISTORICAL,
      page: 1,
      limit: 20,
    });
    expect(prisma.productFile.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          currentForProduct: { is: null },
        }),
      }),
    );
  });

  it("applies upload date and size filters and rejects an inverted size range", async () => {
    const { prisma, service } = createHarness();
    prisma.productFile.findMany.mockResolvedValue([]);
    prisma.productFile.count.mockResolvedValue(0);
    const expectedToDate = new Date("2026-09-04");
    expectedToDate.setHours(23, 59, 59, 999);

    await service.productFileInventory({
      fromDate: "2026-09-01",
      toDate: "2026-09-04",
      minSize: 1024,
      maxSize: 4096,
      page: 1,
      limit: 20,
    });

    expect(prisma.productFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: {
            gte: new Date("2026-09-01"),
            lte: expectedToDate,
          },
          size: { gte: 1024, lte: 4096 },
        }),
      }),
    );

    await expect(
      service.productFileInventory({
        minSize: 4096,
        maxSize: 1024,
        page: 1,
        limit: 20,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.productFileInventory({
        fromDate: "2026-09-04",
        toDate: "2026-09-01",
        page: 1,
        limit: 20,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
