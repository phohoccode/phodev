import { Injectable, NotFoundException } from "@nestjs/common";
import { ProductStatus, ReviewStatus, SellerStatus, UserStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ProductQueryDto } from "./dto/product-query.dto";
import { CouponsService } from "../coupons/coupons.service";

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
  ) {}

  async findAll(query: ProductQueryDto, role?: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const skip = (page - 1) * limit;
    const status =
      role === "admin" || role === "seller" ? query.status : undefined;
    const where: any = {
      deletedAt: null,
      status: status ?? ProductStatus.approved,
      ...(role === "admin" || role === "seller"
        ? {}
        : { seller: { deletedAt: null, status: SellerStatus.approved, user: { status: UserStatus.active } } }),
      ...(query.category && query.category !== "all"
        ? { category: { slug: query.category } }
        : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            price: {
              ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
              ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
            },
          }
        : {}),
      ...(query.rating !== undefined
        ? { averageRating: { gte: query.rating } }
        : {}),
    };

    if (query.q) {
      where.OR = [
        { title: { contains: query.q } },
        { shortDescription: { contains: query.q } },
        { description: { contains: query.q } },
        { seller: { shopName: { contains: query.q } } },
      ];
    }

    if (query.technology && query.technology !== "all") {
      const technology = this.normalizeTechnology(query.technology);
      const candidates = await this.prisma.product.findMany({
        where,
        include: this.productInclude(),
        orderBy: this.orderBy(query.sort),
      });
      const matched = candidates.filter((product) =>
        this.productMatchesTechnology(product.technologies, technology),
      );

      return this.paginate(
        matched
          .slice(skip, skip + limit)
          .map((item) => this.serializeProduct(item)),
        matched.length,
        page,
        limit,
      );
    }

    const orderBy = this.orderBy(query.sort);
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: this.productInclude(),
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return this.paginate(
      items.map((item) => this.serializeProduct(item)),
      total,
      page,
      limit,
    );
  }

  async findBySlug(slug: string) {
    await this.couponsService.expireReservations();
    const product = await this.prisma.product.findFirst({
      where: {
        slug,
        deletedAt: null,
        status: ProductStatus.approved,
        seller: {
          deletedAt: null,
          status: SellerStatus.approved,
          user: { status: UserStatus.active },
        },
      },
      include: {
        ...this.productInclude(),
        coupons: {
          where: { isPublic: true, isActive: true, deletedAt: null },
          orderBy: { createdAt: "desc" },
        },
        reviews: {
          where: { status: ReviewStatus.visible, deletedAt: null },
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
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!product) throw new NotFoundException("Không tìm thấy sản phẩm.");
    return {
      ...this.serializeProduct(product),
      reviews: product.reviews.map((review) => this.serializeReview(review)),
    };
  }

  async categories() {
    const categories = await this.prisma.category.findMany({
      where: { deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    return categories.map(({ id, name, slug, description, iconUrl }) => ({
      id,
      name,
      slug,
      description,
      iconUrl,
    }));
  }

  private productInclude() {
    return {
      category: { select: { id: true, name: true, slug: true } },
      seller: {
        select: { id: true, shopName: true, slug: true, avatarUrl: true },
      },
      images: {
        orderBy: [
          { isThumbnail: "desc" as const },
          { sortOrder: "asc" as const },
        ],
      },
    };
  }

  private orderBy(sort = "latest"): any {
    if (sort === "price_asc") return { price: "asc" };
    if (sort === "price_desc") return { price: "desc" };
    if (sort === "best_selling") return { salesCount: "desc" };
    if (sort === "highest_rating") return { averageRating: "desc" };
    if (sort === "most_reviewed") return { reviewCount: "desc" };
    return { createdAt: "desc" };
  }

  private paginate(
    items: unknown[],
    total: number,
    page: number,
    limit: number,
  ) {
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
      coupons: product.coupons
        ? product.coupons
            .filter(
              (coupon: any) =>
                coupon.isPublic &&
                !this.couponsService.availabilityError(coupon),
            )
            .map((coupon: any) =>
              this.couponsService.serializeCoupon(coupon),
            )
        : undefined,
    };
  }

  private serializeReview(review: any) {
    return {
      id: review.id,
      rating: review.rating,
      content: review.content,
      status: review.status,
      createdAt: review.createdAt,
      user: {
        id: review.user.id,
        fullName: review.user.fullName,
        username: review.user.username,
        avatarUrl: review.user.avatarUrl,
      },
    };
  }

  private productMatchesTechnology(technologies: unknown, selected: string) {
    if (!selected) return true;
    if (!Array.isArray(technologies)) return false;

    return technologies.some((technology) => {
      if (typeof technology === "string") {
        return this.normalizeTechnology(technology) === selected;
      }
      if (technology && typeof technology === "object") {
        const value = technology as { slug?: unknown; name?: unknown };
        return [value.slug, value.name]
          .filter((item): item is string => typeof item === "string")
          .some((item) => this.normalizeTechnology(item) === selected);
      }
      return false;
    });
  }

  private normalizeTechnology(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/\./g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/-js$/, "js");
  }
}
