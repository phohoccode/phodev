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
        select: { id: true, emailEnabled: true },
      }),
      this.prisma.shopFollow.count({ where: { sellerId } }),
    ]);

    return {
      following: Boolean(follow),
      emailEnabled: follow?.emailEnabled ?? false,
      followerCount,
    };
  }

  async follow(userId: string, sellerId: string) {
    const seller = await this.findFollowableSeller(sellerId);
    this.assertNotOwnShop(userId, seller.userId);

    try {
      await this.prisma.shopFollow.create({
        data: { followerId: userId, sellerId, emailEnabled: true },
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
      select: { emailEnabled: true },
    });
    return {
      following: true,
      emailEnabled: follow?.emailEnabled ?? true,
      followerCount: await this.prisma.shopFollow.count({
        where: { sellerId },
      }),
    };
  }

  async unfollow(userId: string, sellerId: string) {
    const seller = await this.findFollowableSeller(sellerId);
    this.assertNotOwnShop(userId, seller.userId);

    await this.prisma.shopFollow.deleteMany({
      where: { followerId: userId, sellerId },
    });

    return {
      following: false,
      emailEnabled: false,
      followerCount: await this.prisma.shopFollow.count({
        where: { sellerId },
      }),
    };
  }

  async updateFollowEmailPreference(
    userId: string,
    sellerId: string,
    emailEnabled: boolean,
  ) {
    const seller = await this.findFollowableSeller(sellerId);
    this.assertNotOwnShop(userId, seller.userId);

    const updated = await this.prisma.shopFollow.updateMany({
      where: { followerId: userId, sellerId },
      data: { emailEnabled },
    });
    if (updated.count !== 1) {
      throw new NotFoundException("Bạn chưa theo dõi gian hàng này.");
    }

    return {
      following: true,
      emailEnabled,
      followerCount: await this.prisma.shopFollow.count({
        where: { sellerId },
      }),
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
