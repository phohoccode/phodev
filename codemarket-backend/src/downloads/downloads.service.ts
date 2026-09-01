import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { createReadStream, existsSync, statSync } from 'fs';
import type { Readable } from 'stream';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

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
        product: {
          select: {
            id: true,
            title: true,
            slug: true,
            price: true,
            category: { select: { id: true, name: true, slug: true } },
            seller: { select: { id: true, shopName: true, slug: true } },
            files: {
              where: { isActive: true, deletedAt: null },
              select: {
                id: true,
                originalName: true,
                fileName: true,
                fileExt: true,
                mimeType: true,
                size: true,
                version: true,
                createdAt: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const byProduct = new Map<string, any>();
    for (const item of orderItems) {
      if (!byProduct.has(item.productId)) {
        byProduct.set(item.productId, {
          orderItemId: item.id,
          order: item.order,
          product: {
            ...item.product,
            price: Number(item.product.price),
          },
          files: item.product.files,
        });
      }
    }

    return Array.from(byProduct.values());
  }

  async findProductFiles(userId: string, productId: string) {
    await this.assertCanDownloadProduct(userId, productId);

    return this.prisma.productFile.findMany({
      where: {
        productId,
        isActive: true,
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
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async prepareDownload(
    userId: string,
    productFileId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const productFile = await this.prisma.productFile.findFirst({
      where: {
        id: productFileId,
        isActive: true,
        deletedAt: null,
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
      select: { id: true },
    });

    if (!orderItem) {
      throw new ForbiddenException('Bạn cần mua sản phẩm trước khi tải xuống.');
    }

    return orderItem;
  }
}
