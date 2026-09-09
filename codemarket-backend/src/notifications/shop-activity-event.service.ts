import { Injectable } from "@nestjs/common";
import {
  Prisma,
  ProductStatus,
  SellerStatus,
  ShopActivityEventType,
  UserStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export type ShopActivityDbClient = PrismaService | Prisma.TransactionClient;

export const productPublicWhere = (
  productId?: string,
): Prisma.ProductWhereInput => ({
  ...(productId ? { id: productId } : {}),
  status: ProductStatus.approved,
  deletedAt: null,
  seller: {
    deletedAt: null,
    status: SellerStatus.approved,
    user: { status: UserStatus.active },
  },
});

@Injectable()
export class ShopActivityEventService {
  constructor(private readonly prisma: PrismaService) {}

  async captureProductFirstPublic(
    client: ShopActivityDbClient,
    productId: string,
    occurredAt: Date,
  ) {
    const product = await client.product.findFirst({
      where: { ...productPublicWhere(productId), firstPublishedAt: null },
      select: {
        id: true,
        sellerId: true,
        title: true,
        slug: true,
        seller: { select: { shopName: true } },
      },
    });
    if (!product) return false;

    const marked = await client.product.updateMany({
      where: { ...productPublicWhere(product.id), firstPublishedAt: null },
      data: { firstPublishedAt: occurredAt },
    });
    if (marked.count !== 1) return false;

    await client.shopActivityEvent.createMany({
      data: [
        {
          type: ShopActivityEventType.SHOP_NEW_PRODUCT,
          sellerId: product.sellerId,
          productId: product.id,
          sellerName: product.seller.shopName,
          entityTitle: product.title,
          entitySlug: product.slug,
          occurredAt,
          emailFanoutEnabled: true,
          idempotencyKey: `SHOP_NEW_PRODUCT:${product.id}`,
        },
      ],
      skipDuplicates: true,
    });
    return true;
  }

  async captureSellerProductsFirstPublic(
    client: ShopActivityDbClient,
    sellerId: string,
    occurredAt: Date,
  ) {
    const products = await client.product.findMany({
      where: {
        ...productPublicWhere(),
        sellerId,
        firstPublishedAt: null,
      },
      select: {
        id: true,
        sellerId: true,
        title: true,
        slug: true,
        seller: { select: { shopName: true } },
      },
    });
    if (!products.length) return 0;

    await client.product.updateMany({
      where: {
        ...productPublicWhere(),
        id: { in: products.map((product) => product.id) },
        firstPublishedAt: null,
      },
      data: { firstPublishedAt: occurredAt },
    });
    const created = await client.shopActivityEvent.createMany({
      data: products.map((product) => ({
        type: ShopActivityEventType.SHOP_NEW_PRODUCT,
        sellerId: product.sellerId,
        productId: product.id,
        sellerName: product.seller.shopName,
        entityTitle: product.title,
        entitySlug: product.slug,
        occurredAt,
        emailFanoutEnabled: true,
        idempotencyKey: `SHOP_NEW_PRODUCT:${product.id}`,
      })),
      skipDuplicates: true,
    });
    return created.count;
  }

  async captureVoucherFirstActive(
    client: ShopActivityDbClient,
    voucherId: string,
    observedAt: Date,
    transitionOccurredAt?: Date,
  ) {
    const voucher = await client.coupon.findFirst({
      where: {
        id: voucherId,
        firstActiveAt: null,
        deletedAt: null,
        isActive: true,
        isPublic: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: observedAt } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: observedAt } }] },
        ],
        product: productPublicWhere(),
      },
      select: {
        id: true,
        code: true,
        startsAt: true,
        createdAt: true,
        product: {
          select: {
            id: true,
            sellerId: true,
            slug: true,
            firstPublishedAt: true,
            seller: { select: { shopName: true } },
          },
        },
      },
    });
    if (!voucher?.product) return false;

    const occurredAt =
      transitionOccurredAt ??
      new Date(
        Math.max(
          (voucher.startsAt ?? voucher.createdAt).getTime(),
          (voucher.product.firstPublishedAt ?? observedAt).getTime(),
        ),
      );
    const marked = await client.coupon.updateMany({
      where: {
        id: voucher.id,
        firstActiveAt: null,
        deletedAt: null,
        isActive: true,
        isPublic: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: observedAt } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: observedAt } }] },
        ],
        product: productPublicWhere(),
      },
      data: { firstActiveAt: occurredAt },
    });
    if (marked.count !== 1) return false;

    await client.shopActivityEvent.createMany({
      data: [
        {
          type: ShopActivityEventType.SHOP_NEW_VOUCHER,
          sellerId: voucher.product.sellerId,
          productId: voucher.product.id,
          voucherId: voucher.id,
          sellerName: voucher.product.seller.shopName,
          entityTitle: voucher.code,
          entitySlug: voucher.product.slug,
          occurredAt,
          emailFanoutEnabled: true,
          idempotencyKey: `SHOP_NEW_VOUCHER:${voucher.id}`,
        },
      ],
      skipDuplicates: true,
    });
    return true;
  }

  async captureDueFirstPublicTransitions(limit: number) {
    const now = new Date();
    const products = await this.prisma.product.findMany({
      where: { ...productPublicWhere(), firstPublishedAt: null },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: limit,
      select: { id: true },
    });
    for (const product of products) {
      await this.prisma.$transaction((tx) =>
        this.captureProductFirstPublic(tx, product.id, now),
      );
    }

    const vouchers = await this.prisma.coupon.findMany({
      where: {
        firstActiveAt: null,
        deletedAt: null,
        isActive: true,
        isPublic: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
        product: productPublicWhere(),
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: limit,
      select: { id: true },
    });
    for (const voucher of vouchers) {
      await this.prisma.$transaction((tx) =>
        this.captureVoucherFirstActive(tx, voucher.id, now),
      );
    }
    return products.length + vouchers.length;
  }
}
