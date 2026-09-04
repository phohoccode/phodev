import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { createReadStream, existsSync, statSync } from 'fs';
import type { Readable } from 'stream';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { OrderQueryDto } from '../orders/dto/order-query.dto';
import { ProductVersionHistoryQueryDto } from '../common/dto/product-version-history-query.dto';
import {
  decodeProductVersionHistoryCursor,
  productVersionHistoryCursorPage,
  productVersionHistoryCursorWhere,
} from '../common/pagination/product-version-history-cursor';

@Injectable()
export class DownloadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async findPurchasedProducts(userId: string) {
    const orderItems = await this.prisma.orderItem.findMany({
      where: {
        refunds: { none: { status: 'COMPLETED' } },
        order: {
          userId,
          status: OrderStatus.paid,
          deletedAt: null,
        },
      },
      include: {
        order: { select: { id: true, orderNumber: true, paidAt: true } },
        productFile: {
          select: {
            id: true,
            version: true,
            changelog: true,
            originalName: true,
            fileExt: true,
            mimeType: true,
            size: true,
            publishedAt: true,
            createdAt: true,
          },
        },
        product: {
          select: {
            id: true,
            title: true,
            slug: true,
            price: true,
            category: { select: { id: true, name: true, slug: true } },
            seller: { select: { id: true, shopName: true, slug: true } },
            currentProductFileId: true,
            currentProductFile: {
              select: {
                id: true,
                version: true,
                changelog: true,
                originalName: true,
                fileExt: true,
                mimeType: true,
                size: true,
                publishedAt: true,
                createdAt: true,
              },
            },
            files: {
              where: {
                version: { not: null },
                publishedAt: { not: null },
                deletedAt: null,
              },
              select: {
                id: true,
                originalName: true,
                fileName: true,
                fileExt: true,
                mimeType: true,
                size: true,
                version: true,
                changelog: true,
                publishedAt: true,
                createdAt: true,
              },
              orderBy: [
                { publishedAt: 'desc' },
                { createdAt: 'desc' },
                { id: 'desc' },
              ],
              take: 100,
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    const byProduct = new Map<string, any>();
    for (const item of orderItems) {
      if (!byProduct.has(item.productId)) {
        const currentVersion = item.product.currentProductFile?.publishedAt
          ? item.product.currentProductFile
          : (item.product.files[0] ?? null);
        byProduct.set(item.productId, {
          orderItemId: item.id,
          order: item.order,
          product: {
            ...item.product,
            price: Number(item.product.price),
          },
          purchasedVersion:
            item.productFile ?? currentVersion,
          currentVersion,
          files: item.product.files.map((file) => ({
            ...file,
            isCurrent: file.id === currentVersion?.id,
            isPurchased:
              file.id ===
              (item.productFile?.id ?? currentVersion?.id),
          })),
        });
      }
    }

    return Array.from(byProduct.values());
  }

  async findPurchasedProductsPage(userId: string, query: OrderQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const [rows, countRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ productId: string }>>`
        SELECT oi.product_id AS productId
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = ${userId}
          AND o.status = 'paid'
          AND o.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM refunds r
            WHERE r.order_item_id = oi.id AND r.status = 'COMPLETED'
          )
        GROUP BY oi.product_id
        ORDER BY MAX(oi.created_at) DESC, oi.product_id DESC
        LIMIT ${limit} OFFSET ${skip}
      `,
      this.prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(DISTINCT oi.product_id) AS total
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = ${userId}
          AND o.status = 'paid'
          AND o.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM refunds r
            WHERE r.order_item_id = oi.id AND r.status = 'COMPLETED'
          )
      `,
    ]);
    const ids = rows.map((row) => row.productId);
    if (!ids.length) {
      return this.paginate([], Number(countRows[0]?.total ?? 0), page, limit);
    }
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        title: true,
        slug: true,
        price: true,
        category: { select: { id: true, name: true, slug: true } },
        seller: { select: { id: true, shopName: true, slug: true } },
        currentProductFileId: true,
        currentProductFile: {
          select: { id: true, version: true, changelog: true, originalName: true, fileExt: true, mimeType: true, size: true, publishedAt: true, createdAt: true },
        },
        files: {
          where: {
            version: { not: null },
            publishedAt: { not: null },
            deletedAt: null,
          },
          select: { id: true, originalName: true, fileName: true, fileExt: true, mimeType: true, size: true, version: true, changelog: true, publishedAt: true, createdAt: true },
          orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
          take: 100,
        },
        orderItems: {
          where: {
            order: { userId, status: OrderStatus.paid, deletedAt: null },
            refunds: { none: { status: 'COMPLETED' } },
          },
          select: {
            id: true,
            productFile: {
              select: { id: true, version: true, changelog: true, originalName: true, fileExt: true, mimeType: true, size: true, publishedAt: true, createdAt: true },
            },
            order: { select: { id: true, orderNumber: true, paidAt: true } },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
      },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    const items = ids.flatMap((id) => {
      const product = byId.get(id);
      const orderItem = product?.orderItems[0];
      if (!product || !orderItem) return [];
      const currentVersion = product.currentProductFile?.publishedAt
        ? product.currentProductFile
        : (product.files[0] ?? null);
      return [{
        orderItemId: orderItem.id,
        order: orderItem.order,
        product: { id: product.id, title: product.title, slug: product.slug, price: Number(product.price), category: product.category, seller: product.seller },
        purchasedVersion: orderItem.productFile ?? currentVersion,
        currentVersion,
        files: product.files.map((file) => ({
          ...file,
          isCurrent: file.id === currentVersion?.id,
          isPurchased:
            file.id ===
            (orderItem.productFile?.id ?? currentVersion?.id),
        })),
      }];
    });
    return this.paginate(items, Number(countRows[0]?.total ?? 0), page, limit);
  }

  async findPurchasedProductSummariesPage(userId: string, query: OrderQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    // Group by product in SQL before applying OFFSET/LIMIT. This preserves the
    // legacy one-entry-per-product semantics without materializing every paid
    // order item in Node.js.
    const [rows, countRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ productId: string }>>`
        SELECT oi.product_id AS productId
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = ${userId}
          AND o.status = 'paid'
          AND o.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM refunds r
            WHERE r.order_item_id = oi.id AND r.status = 'COMPLETED'
          )
        GROUP BY oi.product_id
        ORDER BY MAX(oi.created_at) DESC, oi.product_id DESC
        LIMIT ${limit} OFFSET ${skip}
      `,
      this.prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(DISTINCT oi.product_id) AS total
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = ${userId}
          AND o.status = 'paid'
          AND o.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM refunds r
            WHERE r.order_item_id = oi.id AND r.status = 'COMPLETED'
          )
      `,
    ]);
    const ids = rows.map((row) => row.productId);
    if (!ids.length) {
      return this.paginate([], Number(countRows[0]?.total ?? 0), page, limit);
    }
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        title: true,
        slug: true,
        price: true,
        category: { select: { id: true, name: true, slug: true } },
        seller: { select: { id: true, shopName: true, slug: true } },
        currentProductFileId: true,
        currentProductFile: {
          select: { id: true, version: true, changelog: true, originalName: true, fileName: true, fileExt: true, mimeType: true, size: true, publishedAt: true, createdAt: true },
        },
        orderItems: {
          where: {
            order: { userId, status: OrderStatus.paid, deletedAt: null },
            refunds: { none: { status: 'COMPLETED' } },
          },
          select: {
            id: true,
            productFile: {
              select: { id: true, version: true, changelog: true, originalName: true, fileName: true, fileExt: true, mimeType: true, size: true, publishedAt: true, createdAt: true },
            },
            order: { select: { id: true, orderNumber: true, paidAt: true } },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
        _count: {
          select: {
            files: {
              where: {
                version: { not: null },
                publishedAt: { not: null },
                deletedAt: null,
              },
            },
          },
        },
      },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    const items = ids.flatMap((id) => {
      const product = byId.get(id);
      const orderItem = product?.orderItems[0];
      if (!product || !orderItem) return [];
      const currentVersion = product.currentProductFile?.publishedAt
        ? product.currentProductFile
        : null;
      const purchasedVersion = orderItem.productFile ?? currentVersion;
      const immediateVersions = [currentVersion, purchasedVersion].filter(
        (file): file is NonNullable<typeof file> => Boolean(file),
      );
      const files = Array.from(
        new Map(immediateVersions.map((file) => [file.id, file])).values(),
      ).map((file) => ({
        ...file,
        isCurrent: file.id === currentVersion?.id,
        isPurchased: file.id === purchasedVersion?.id,
      }));
      const countedImmediateVersionIds = new Set(
        immediateVersions
          .filter((file) => file.version && file.publishedAt)
          .map((file) => file.id),
      );
      return [{
        orderItemId: orderItem.id,
        order: orderItem.order,
        product: { id: product.id, title: product.title, slug: product.slug, price: Number(product.price), category: product.category, seller: product.seller },
        purchasedVersion,
        currentVersion,
        files,
        versionHistoryTotal: Math.max(
          0,
          product._count.files - countedImmediateVersionIds.size,
        ),
      }];
    });
    return this.paginate(items, Number(countRows[0]?.total ?? 0), page, limit);
  }

  private paginate(items: unknown[], total: number, page: number, limit: number) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return { items, total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
  }

  async findProductFiles(userId: string, productId: string) {
    const orderItem = await this.assertCanDownloadProduct(userId, productId);

    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        currentProductFileId: true,
        currentProductFile: {
          select: { id: true, publishedAt: true },
        },
        files: {
          where: {
            version: { not: null },
            publishedAt: { not: null },
            deletedAt: null,
          },
          select: {
            id: true,
            originalName: true,
            fileName: true,
            fileExt: true,
            mimeType: true,
            size: true,
            version: true,
            changelog: true,
            publishedAt: true,
            createdAt: true,
          },
          orderBy: [
            { publishedAt: 'desc' },
            { createdAt: 'desc' },
            { id: 'desc' },
          ],
          take: 100,
        },
      },
    });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
    const currentProductFileId = product.currentProductFile?.publishedAt
      ? product.currentProductFile.id
      : product.files[0]?.id;
    return product.files.map((file) => ({
      ...file,
      isCurrent: file.id === currentProductFileId,
      isPurchased: file.id === orderItem.productFileId,
    }));
  }

  async findProductFilesPage(
    userId: string,
    productId: string,
    query: ProductVersionHistoryQueryDto,
  ) {
    const orderItem = await this.assertCanDownloadProduct(userId, productId);
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        currentProductFileId: true,
        currentProductFile: { select: { id: true, publishedAt: true } },
      },
    });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');

    const limit = query.limit ?? 10;
    const cursor = decodeProductVersionHistoryCursor(query.cursor, productId);
    const afterCursor = productVersionHistoryCursorWhere(cursor);
    const currentProductFileId = product.currentProductFile?.publishedAt
      ? product.currentProductFileId
      : null;
    const where: Prisma.ProductFileWhereInput = {
      productId,
      version: { not: null },
      publishedAt: { not: null },
      deletedAt: null,
      ...(afterCursor ? { AND: [afterCursor] } : {}),
    };
    const rows = await this.prisma.productFile.findMany({
      where,
      select: {
        id: true,
        originalName: true,
        fileName: true,
        fileExt: true,
        mimeType: true,
        size: true,
        version: true,
        changelog: true,
        publishedAt: true,
        createdAt: true,
      },
      orderBy: [
        { publishedAt: 'desc' },
        { createdAt: 'desc' },
        { id: 'desc' },
      ],
      take: limit + 1,
    });
    const page = productVersionHistoryCursorPage(productId, rows, limit);

    return {
      ...page,
      items: page.items.map((file) => ({
        ...file,
        isCurrent: file.id === currentProductFileId,
        isPurchased: file.id === orderItem.productFileId,
      })),
    };
  }

  async prepareDownload(
    userId: string,
    productFileId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const productFile = await this.prisma.productFile.findFirst({
      where: {
        id: productFileId,
        deletedAt: null,
        OR: [
          { version: { not: null }, publishedAt: { not: null } },
          { version: null, isActive: true },
        ],
      },
      include: {
        product: {
          select: { id: true, title: true },
        },
      },
    });

    if (!productFile) {
      throw new NotFoundException('Không tìm thấy tệp sản phẩm.');
    }

    const orderItem = await this.assertCanDownloadProduct(userId, productFile.productId);

    // Prepare the stream before recording telemetry. A failed R2/file lookup
    // must not create a successful-looking download event or increment stats.
    let preparedFile: {
      stream: Readable;
      fileName: string;
      mimeType: string;
      size: number;
    };
    if (productFile.storageDriver === 'r2' && productFile.storageKey) {
      const privateFile = await this.storageService.streamPrivateFile(productFile.storageKey);
      preparedFile = {
        stream: privateFile.stream,
        fileName: productFile.originalName,
        mimeType: privateFile.contentType || productFile.mimeType || 'application/octet-stream',
        size: privateFile.contentLength ?? productFile.size,
      };
    } else {
      const filePath = path.isAbsolute(productFile.path)
        ? productFile.path
        : path.join(process.cwd(), productFile.path);

      if (!existsSync(filePath)) {
        throw new NotFoundException('Tệp sản phẩm không còn trên hệ thống.');
      }

      const stat = statSync(filePath);
      preparedFile = {
        stream: createReadStream(filePath),
        fileName: productFile.originalName,
        mimeType: productFile.mimeType || 'application/octet-stream',
        size: stat.size,
      };
    }

    // This is a "started" event: authorization and stream acquisition have
    // succeeded. Completion/failure telemetry is intentionally a separate
    // concern from this request path.
    await this.prisma.$transaction([
      this.prisma.download.create({
        data: {
          userId,
          productId: productFile.productId,
          orderItemId: orderItem.id,
          productFileId: productFile.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      }),
      this.prisma.product.update({
        where: { id: productFile.productId },
        data: { downloadCount: { increment: 1 } },
      }),
    ]);
    return preparedFile;
  }

  private async assertCanDownloadProduct(userId: string, productId: string) {
    const orderItem = await this.prisma.orderItem.findFirst({
      where: {
        productId,
        refunds: { none: { status: 'COMPLETED' } },
        order: {
          userId,
          status: OrderStatus.paid,
          deletedAt: null,
        },
      },
      select: { id: true, productFileId: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    if (!orderItem) {
      throw new ForbiddenException('Bạn cần mua sản phẩm trước khi tải xuống.');
    }

    return orderItem;
  }
}
