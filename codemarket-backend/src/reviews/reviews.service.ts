import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { OrderStatus, ReviewStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SellerRankingService } from "../sellers/seller-ranking.service";
import { CreateReviewDto } from "./dto/create-review.dto";
import { ReviewQueryDto } from "./dto/review-query.dto";

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly sellerRankingService?: SellerRankingService,
  ) {}

  async create(userId: string, productId: string, dto: CreateReviewDto) {
    const existing = await this.prisma.review.findUnique({
      where: { userId_productId: { userId, productId } },
    });
    if (existing && !existing.deletedAt)
      throw new ConflictException("Bạn đã đánh giá sản phẩm này.");

    const orderItem = await this.prisma.orderItem.findFirst({
      where: {
        productId,
        refunds: { none: { status: "COMPLETED" } },
        order: { userId, status: OrderStatus.paid, deletedAt: null },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (!orderItem)
      throw new ForbiddenException("Chỉ người mua sản phẩm mới có thể đánh giá.");

    const review = existing
      ? await this.prisma.review.update({
          where: { id: existing.id },
          data: {
            rating: dto.rating,
            content: dto.content,
            status: ReviewStatus.visible,
            deletedAt: null,
            orderItemId: orderItem.id,
          },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                username: true,
                avatarUrl: true,
              },
            },
          },
        })
      : await this.prisma.review.create({
          data: {
            userId,
            productId,
            orderItemId: orderItem.id,
            rating: dto.rating,
            content: dto.content,
          },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                username: true,
                avatarUrl: true,
              },
            },
          },
        });

    this.sellerRankingService?.invalidateCache();
    await this.recalculateProductRating(productId);
    return review;
  }

  async list(productId: string) {
    return this.prisma.review.findMany({
      where: { productId, status: ReviewStatus.visible, deletedAt: null },
      include: {
        user: {
          select: { id: true, fullName: true, username: true, avatarUrl: true },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }

  async listPage(productId: string, query: ReviewQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { productId, status: ReviewStatus.visible, deletedAt: null };
    const [items, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items,
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  async eligibility(userId: string, productId: string) {
    const [orderItem, review] = await Promise.all([
      this.prisma.orderItem.findFirst({
        where: {
          productId,
          refunds: { none: { status: "COMPLETED" } },
          order: { userId, status: OrderStatus.paid, deletedAt: null },
        },
      }),
      this.prisma.review.findUnique({
        where: { userId_productId: { userId, productId } },
      }),
    ]);
    return {
      canReview: Boolean(orderItem && (!review || review.deletedAt)),
      hasPurchased: Boolean(orderItem),
      hasReviewed: Boolean(review && !review.deletedAt),
    };
  }

  async sellerReviews(userId: string, role: string) {
    const seller =
      role === "admin"
        ? null
        : await this.prisma.sellerProfile.findUnique({ where: { userId } });
    if (role !== "admin" && !seller)
      throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
    return this.prisma.review.findMany({
      where: {
        deletedAt: null,
        product: role === "admin" ? {} : { sellerId: seller!.id },
      },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        product: {
          select: {
            id: true,
            title: true,
            slug: true,
            averageRating: true,
            reviewCount: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }

  async hide(reviewId: string) {
    const review = await this.prisma.review.update({
      where: { id: reviewId },
      data: { status: ReviewStatus.hidden },
    });
    this.sellerRankingService?.invalidateCache();
    await this.recalculateProductRating(review.productId);
    return review;
  }

  async recalculateProductRating(productId: string) {
    const aggregate = await this.prisma.review.aggregate({
      where: { productId, status: ReviewStatus.visible, deletedAt: null },
      _avg: { rating: true },
      _count: { rating: true },
    });
    await this.prisma.product.update({
      where: { id: productId },
      data: {
        averageRating: Number((aggregate._avg.rating ?? 0).toFixed(2)),
        reviewCount: aggregate._count.rating,
      },
    });
  }
}
