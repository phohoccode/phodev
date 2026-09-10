import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  ProductStatus,
  SellerStatus,
  UserStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SellerProductsQueryDto } from "./dto/seller-products-query.dto";
import { FollowedShopsQueryDto } from "./dto/followed-shops-query.dto";
import { UpdateShopFollowPreferencesDto } from "./dto/update-shop-follow-preferences.dto";
import {
  aggregateSellerReputation,
  toSellerReputationStats,
} from "./seller-reputation";

const PUBLIC_SELLER_VISIBILITY = {
  deletedAt: null,
  status: SellerStatus.approved,
  user: { status: UserStatus.active },
} satisfies Prisma.SellerProfileWhereInput;

const SELLER_NOT_FOUND_MESSAGE = "Không tìm thấy người bán.";

@Injectable()
export class SellersService {
  constructor(private readonly prisma: PrismaService) {}

  async findPublicProfile(slug: string) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: {
        slug,
        ...PUBLIC_SELLER_VISIBILITY,
      },
      select: {
        id: true,
        shopName: true,
        slug: true,
        bio: true,
        avatarUrl: true,
        createdAt: true,
      },
    });

    if (!seller) throw new NotFoundException(SELLER_NOT_FOUND_MESSAGE);

    const productWhere = {
      sellerId: seller.id,
      status: ProductStatus.approved,
      deletedAt: null,
    };
    const [productAggregate, reputationRows, followerCount] = await Promise.all(
      [
        this.prisma.product.aggregate({
          where: productWhere,
          _count: { _all: true },
          _sum: { salesCount: true },
        }),
        aggregateSellerReputation(this.prisma, [seller.id]),
        this.prisma.shopFollow.count({ where: { sellerId: seller.id } }),
      ],
    );
    const totalProducts = productAggregate._count._all;
    const totalSales = productAggregate._sum.salesCount ?? 0;
    // Public reputation is lifetime and review-weighted, shared with ranking.
    const reputation = toSellerReputationStats(reputationRows[0]);

    return {
      id: seller.id,
      shopName: seller.shopName,
      displayName: seller.shopName,
      slug: seller.slug,
      bio: seller.bio,
      avatarUrl: seller.avatarUrl,
      totalProducts,
      averageRating: reputation.averageRating,
      reviewCount: reputation.reviewCount,
      totalSales,
      followerCount,
      joinedAt: seller.createdAt,
    };
  }

  async getFollowState(userId: string, sellerId: string) {
    await this.findFollowableSeller(sellerId);
    const [follow, followerCount] = await Promise.all([
      this.prisma.shopFollow.findUnique({
        where: { followerId_sellerId: { followerId: userId, sellerId } },
        select: {
          id: true,
          notifyNewProducts: true,
          notifyVouchers: true,
          emailEnabled: true,
        },
      }),
      this.prisma.shopFollow.count({ where: { sellerId } }),
    ]);

    return {
      following: Boolean(follow),
      preferences: this.followPreferences(follow),
      followerCount,
    };
  }

  async getFollowing(userId: string, query: FollowedShopsQueryDto) {
    const limit = query.limit ?? 20;
    const cursor = query.cursor ? this.decodeFollowCursor(query.cursor) : null;
    const search = query.q?.trim();
    const rows = await this.prisma.shopFollow.findMany({
      where: {
        followerId: userId,
        ...(search
          ? {
              seller: {
                OR: [
                  { shopName: { contains: search } },
                  { slug: { contains: search } },
                ],
              },
            }
          : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        createdAt: true,
        notifyNewProducts: true,
        notifyVouchers: true,
        emailEnabled: true,
        seller: {
          select: {
            id: true,
            shopName: true,
            slug: true,
            avatarUrl: true,
            status: true,
            deletedAt: true,
            user: { select: { status: true, deletedAt: true } },
          },
        },
      },
    });
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const last = page.at(-1);

    return {
      items: page.map((follow) => ({
        seller: {
          id: follow.seller.id,
          slug: follow.seller.slug,
          displayName: follow.seller.shopName,
          avatarUrl: follow.seller.avatarUrl,
          available:
            follow.seller.status === SellerStatus.approved &&
            !follow.seller.deletedAt &&
            follow.seller.user.status === UserStatus.active &&
            !follow.seller.user.deletedAt,
        },
        followedAt: follow.createdAt,
        preferences: this.followPreferences(follow),
      })),
      nextCursor:
        hasMore && last
          ? Buffer.from(
              JSON.stringify({ at: last.createdAt.toISOString(), id: last.id }),
              "utf8",
            ).toString("base64url")
          : null,
    };
  }

  async follow(userId: string, sellerId: string) {
    const seller = await this.findFollowableSeller(sellerId);
    this.assertNotOwnShop(userId, seller.userId);

    try {
      await this.prisma.shopFollow.create({
        data: {
          followerId: userId,
          sellerId,
          notifyNewProducts: true,
          notifyVouchers: true,
          emailEnabled: true,
        },
        select: { id: true },
      });
    } catch (error) {
      if (
        !(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        )
      ) {
        throw error;
      }
    }

    const follow = await this.prisma.shopFollow.findUnique({
      where: { followerId_sellerId: { followerId: userId, sellerId } },
      select: {
        notifyNewProducts: true,
        notifyVouchers: true,
        emailEnabled: true,
      },
    });
    return {
      following: true,
      preferences: this.followPreferences(
        follow ?? {
          notifyNewProducts: true,
          notifyVouchers: true,
          emailEnabled: true,
        },
      ),
      followerCount: await this.prisma.shopFollow.count({
        where: { sellerId },
      }),
    };
  }

  async unfollow(userId: string, sellerId: string) {
    await this.prisma.shopFollow.deleteMany({
      where: { followerId: userId, sellerId },
    });

    return {
      following: false,
      preferences: this.followPreferences(null),
      followerCount: await this.prisma.shopFollow.count({
        where: { sellerId },
      }),
    };
  }

  async updateFollowPreferences(
    userId: string,
    sellerId: string,
    preferences: UpdateShopFollowPreferencesDto,
  ) {
    if (
      preferences.notifyNewProducts === undefined &&
      preferences.notifyVouchers === undefined &&
      preferences.emailEnabled === undefined
    ) {
      throw new BadRequestException(
        "Cần chọn ít nhất một cài đặt để cập nhật.",
      );
    }
    const existing = await this.prisma.shopFollow.findUnique({
      where: { followerId_sellerId: { followerId: userId, sellerId } },
      select: {
        notifyNewProducts: true,
        notifyVouchers: true,
        newProductsEnabledAt: true,
        vouchersEnabledAt: true,
      },
    });
    if (!existing) {
      throw new NotFoundException("Bạn chưa theo dõi gian hàng này.");
    }
    // A false -> true transition starts at now so pending older events cannot
    // become eligible retroactively. Re-sending the same true value preserves it.
    const enabledAt = new Date();
    const data = {
      ...(preferences.notifyNewProducts === undefined
        ? {}
        : {
            notifyNewProducts: preferences.notifyNewProducts,
            newProductsEnabledAt: preferences.notifyNewProducts
              ? existing.notifyNewProducts
                ? (existing.newProductsEnabledAt ?? enabledAt)
                : enabledAt
              : null,
          }),
      ...(preferences.notifyVouchers === undefined
        ? {}
        : {
            notifyVouchers: preferences.notifyVouchers,
            vouchersEnabledAt: preferences.notifyVouchers
              ? existing.notifyVouchers
                ? (existing.vouchersEnabledAt ?? enabledAt)
                : enabledAt
              : null,
          }),
      ...(preferences.emailEnabled === undefined
        ? {}
        : { emailEnabled: preferences.emailEnabled }),
    };
    try {
      await this.prisma.shopFollow.update({
        where: { followerId_sellerId: { followerId: userId, sellerId } },
        data,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        throw new NotFoundException("Bạn chưa theo dõi gian hàng này.");
      }
      throw error;
    }

    const [follow, followerCount] = await Promise.all([
      this.prisma.shopFollow.findUnique({
        where: { followerId_sellerId: { followerId: userId, sellerId } },
        select: {
          notifyNewProducts: true,
          notifyVouchers: true,
          emailEnabled: true,
        },
      }),
      this.prisma.shopFollow.count({ where: { sellerId } }),
    ]);
    if (!follow) {
      throw new NotFoundException("Bạn chưa theo dõi gian hàng này.");
    }
    return {
      following: true,
      preferences: this.followPreferences(follow),
      followerCount,
    };
  }

  async findPublicProducts(slug: string, query: SellerProductsQueryDto) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: {
        slug,
        ...PUBLIC_SELLER_VISIBILITY,
      },
      select: { id: true },
    });

    if (!seller) throw new NotFoundException(SELLER_NOT_FOUND_MESSAGE);

    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const where: any = {
      sellerId: seller.id,
      deletedAt: null,
      status: ProductStatus.approved,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    };

    if (query.search) {
      where.OR = [
        { title: { contains: query.search } },
        { shortDescription: { contains: query.search } },
        { description: { contains: query.search } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          seller: {
            select: { id: true, shopName: true, slug: true, avatarUrl: true },
          },
          images: { orderBy: [{ isThumbnail: "desc" }, { sortOrder: "asc" }] },
        },
        orderBy: this.orderBy(query.sortBy, query.sortOrder),
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items: items.map((item) => this.serializeProduct(item)),
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  private async findFollowableSeller(sellerId: string) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: { id: sellerId, ...PUBLIC_SELLER_VISIBILITY },
      select: { id: true, userId: true },
    });
    if (!seller) throw new NotFoundException(SELLER_NOT_FOUND_MESSAGE);
    return seller;
  }

  private assertNotOwnShop(userId: string, sellerOwnerId: string) {
    if (userId === sellerOwnerId) {
      throw new BadRequestException({
        code: "CANNOT_FOLLOW_OWN_SHOP",
        message: "Bạn không thể theo dõi gian hàng của chính mình.",
      });
    }
  }

  private followPreferences(
    follow: {
      notifyNewProducts: boolean;
      notifyVouchers: boolean;
      emailEnabled: boolean;
    } | null,
  ) {
    return {
      notifyNewProducts: follow?.notifyNewProducts ?? false,
      notifyVouchers: follow?.notifyVouchers ?? false,
      emailEnabled: follow?.emailEnabled ?? false,
    };
  }

  private decodeFollowCursor(value: string) {
    try {
      const parsed = JSON.parse(
        Buffer.from(value, "base64url").toString("utf8"),
      ) as { at?: unknown; id?: unknown };
      const createdAt = new Date(String(parsed.at ?? ""));
      if (
        typeof parsed.id !== "string" ||
        !parsed.id ||
        Number.isNaN(createdAt.getTime())
      ) {
        throw new Error("invalid cursor");
      }
      return { createdAt, id: parsed.id };
    } catch {
      throw new BadRequestException("Cursor không hợp lệ.");
    }
  }

  private orderBy(sort = "latest", order?: "asc" | "desc"): any {
    if (sort === "price_asc") return [{ price: "asc" }, { id: "asc" }];
    if (sort === "price_desc") return [{ price: "desc" }, { id: "desc" }];
    const direction = order ?? "desc";
    const tieDirection = direction === "asc" ? "asc" : "desc";
    if (sort === "best_selling")
      return [{ salesCount: direction }, { id: tieDirection }];
    if (sort === "highest_rating")
      return [{ averageRating: direction }, { id: tieDirection }];
    if (sort === "most_reviewed")
      return [{ reviewCount: direction }, { id: tieDirection }];
    return [{ createdAt: direction }, { id: tieDirection }];
  }

  private serializeProduct(product: any) {
    const images = (product.images ?? []).map((image: any) => ({
      id: image.id,
      url: image.url,
      alt: image.altText,
      sortOrder: image.sortOrder,
    }));
    const image = images[0]?.url ?? "/placeholder-product.png";
    return {
      id: product.id,
      title: product.title,
      slug: product.slug,
      shortDescription: product.shortDescription,
      description: product.description,
      price: Number(product.price),
      demoUrl: product.demoUrl,
      averageRating: Number(product.averageRating),
      reviewCount: product.reviewCount,
      salesCount: product.salesCount,
      createdAt: product.createdAt,
      category: product.category,
      image,
      images,
      previewImage: image,
      previewTone: "blue",
      technologies: Array.isArray(product.technologies)
        ? product.technologies
        : [],
      seller: {
        ...product.seller,
        rating: Number(product.averageRating),
        productCount: 0,
      },
    };
  }
}
