import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { OrderStatus } from "@prisma/client";
import { Readable } from "node:stream";
import { DownloadsService } from "../../src/downloads/downloads.service";

const historicalFile = {
  id: "file-v1",
  productId: "product-1",
  originalName: "source-1.0.0.zip",
  fileName: "source-1.0.0.zip",
  fileExt: ".zip",
  mimeType: "application/zip",
  size: 7,
  path: "products/product-1/source-1.0.0.zip",
  storageDriver: "r2",
  storageKey: "products/product-1/source-1.0.0.zip",
  version: "1.0.0",
  changelog: null,
  publishedAt: new Date("2026-09-01T00:00:00.000Z"),
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  deletedAt: null,
  product: { id: "product-1", title: "Source Product" },
};

function createHarness() {
  const prisma = {
    orderItem: { findFirst: jest.fn() },
    product: {
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
    productFile: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    download: { create: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const storage = {
    streamPrivateFile: jest.fn().mockResolvedValue({
      stream: Readable.from(Buffer.from("archive")),
      contentLength: 7,
      contentType: "application/zip",
    }),
  };
  return {
    prisma,
    storage,
    service: new DownloadsService(prisma as never, storage as never),
  };
}

describe("buyer product version downloads", () => {
  it("marks the explicit current and latest purchased versions deterministically", async () => {
    const { prisma, service } = createHarness();
    prisma.orderItem.findFirst.mockResolvedValue({
      id: "order-item-1",
      productFileId: "file-v1",
    });
    prisma.product.findUnique.mockResolvedValue({
      currentProductFileId: "file-v2",
      currentProductFile: {
        id: "file-v2",
        publishedAt: new Date("2026-09-04T00:00:00.000Z"),
      },
      files: [
        { ...historicalFile, id: "file-v2", version: "2.0.0" },
        historicalFile,
      ],
    });

    const files = await service.findProductFiles("buyer-1", "product-1");

    expect(files).toEqual([
      expect.objectContaining({
        id: "file-v2",
        isCurrent: true,
        isPurchased: false,
      }),
      expect.objectContaining({
        id: "file-v1",
        isCurrent: false,
        isPurchased: true,
      }),
    ]);
    expect(prisma.orderItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          productId: "product-1",
          refunds: { none: { status: "COMPLETED" } },
          order: expect.objectContaining({
            userId: "buyer-1",
            status: OrderStatus.paid,
          }),
        }),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    );
  });

  it("allows an entitled buyer to stream a retained historical version", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.productFile.findFirst.mockResolvedValue(historicalFile);
    prisma.orderItem.findFirst.mockResolvedValue({
      id: "order-item-1",
      productFileId: "file-v1",
    });

    const result = await service.prepareDownload("buyer-1", "file-v1", {});

    expect(storage.streamPrivateFile).toHaveBeenCalledWith(
      historicalFile.storageKey,
    );
    expect(result).toMatchObject({
      fileName: historicalFile.originalName,
      size: 7,
    });
    expect(prisma.download.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "buyer-1",
        productId: "product-1",
        orderItemId: "order-item-1",
        productFileId: "file-v1",
      }),
    });
  });

  it("paginates every entitled version and marks current and purchased files", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.orderItem.findFirst.mockResolvedValue({
      id: "order-item-1",
      productFileId: "file-purchased",
    });
    prisma.product.findUnique.mockResolvedValue({
      currentProductFileId: "file-current",
      currentProductFile: {
        id: "file-current",
        publishedAt: new Date("2026-09-04T00:00:00.000Z"),
      },
    });
    prisma.productFile.findMany.mockResolvedValue([
      {
        ...historicalFile,
        id: "file-current",
        version: "2.0.0",
        publishedAt: new Date("2026-09-04T00:00:00.000Z"),
        createdAt: new Date("2026-09-04T00:00:00.000Z"),
      },
      {
        ...historicalFile,
        id: "file-v0",
        version: "0.9.0",
        publishedAt: new Date("2026-08-01T00:00:00.000Z"),
        createdAt: new Date("2026-08-01T00:00:00.000Z"),
      },
    ]);

    const result = await service.findProductFilesPage(
      "buyer-1",
      "product-1",
      { limit: 1 },
    );

    expect(result).toMatchObject({
      hasMore: true,
      nextCursor: expect.any(String),
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: "file-current",
      isCurrent: true,
      isPurchased: false,
    });
    expect(prisma.productFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          productId: "product-1",
          version: { not: null },
          publishedAt: { not: null },
          deletedAt: null,
        },
        orderBy: [
          { publishedAt: "desc" },
          { createdAt: "desc" },
          { id: "desc" },
        ],
        take: 2,
      }),
    );
    expect(prisma.productFile.count).not.toHaveBeenCalled();
    const select = prisma.productFile.findMany.mock.calls[0][0].select;
    expect(select).not.toHaveProperty("storageKey");
    expect(select).not.toHaveProperty("bucket");
    expect(select).not.toHaveProperty("path");
    expect(storage.streamPrivateFile).not.toHaveBeenCalled();
  });

  it("does not query history when the buyer has no entitlement", async () => {
    const { prisma, service } = createHarness();
    prisma.orderItem.findFirst.mockResolvedValue(null);

    await expect(
      service.findProductFilesPage("buyer-1", "product-1", {}),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.product.findUnique).not.toHaveBeenCalled();
    expect(prisma.productFile.findMany).not.toHaveBeenCalled();
  });

  it("fails a missing R2 object without recording a successful download", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.productFile.findFirst.mockResolvedValue(historicalFile);
    prisma.orderItem.findFirst.mockResolvedValue({
      id: "order-item-1",
      productFileId: "file-v1",
    });
    storage.streamPrivateFile.mockRejectedValue(
      new NotFoundException("Tệp sản phẩm không còn trên hệ thống."),
    );

    await expect(
      service.prepareDownload("buyer-1", "file-v1", {}),
    ).rejects.toThrow("Tệp sản phẩm không còn trên hệ thống.");
    expect(prisma.download.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("denies every version when no non-refunded paid purchase remains", async () => {
    const { prisma, service, storage } = createHarness();
    prisma.productFile.findFirst.mockResolvedValue(historicalFile);
    prisma.orderItem.findFirst.mockResolvedValue(null);

    await expect(
      service.prepareDownload("buyer-1", "file-v1", {}),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.streamPrivateFile).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
