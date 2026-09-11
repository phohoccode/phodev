import { Injectable, NotFoundException } from "@nestjs/common";
import {
  Prisma,
  ProductStatus,
  ReviewStatus,
  SellerStatus,
  UserStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ProductQueryDto } from "./dto/product-query.dto";
import { CouponsService } from "../coupons/coupons.service";
import { OrderQueryDto } from "../orders/dto/order-query.dto";
import type {
  PublicProductAvailability,
  PublicProductAvailabilityResult,
  PublicProductLookupDetail,
  PublicProductLookupSummary,
} from "./public-product.types";

const PUBLIC_PRODUCT_LOOKUP_SELECT = {
  id: true,
  slug: true,
  title: true,
  shortDescription: true,
  price: true,
  category: { select: { name: true, slug: true } },
  seller: { select: { shopName: true, slug: true } },
  currentProductFile: {
    select: {
      productId: true,
      version: true,
      publishedAt: true,
      deletedAt: true,
    },
  },
} satisfies Prisma.ProductSelect;

const PUBLIC_PRODUCT_DETAIL_SELECT = {
  ...PUBLIC_PRODUCT_LOOKUP_SELECT,
  description: true,
  demoUrl: true,
  technologies: true,
} satisfies Prisma.ProductSelect;

type PublicProductLookupRecord = Prisma.ProductGetPayload<{
  select: typeof PUBLIC_PRODUCT_LOOKUP_SELECT;
}>;

type PublicProductDetailRecord = Prisma.ProductGetPayload<{
  select: typeof PUBLIC_PRODUCT_DETAIL_SELECT;
}>;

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
        : {
            seller: {
              deletedAt: null,
              status: SellerStatus.approved,
              user: { status: UserStatus.active },
            },
          }),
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
      const searchFields = query.compact
        ? [
            { title: { contains: query.q } },
            { shortDescription: { contains: query.q } },
            { seller: { shopName: { contains: query.q } } },
          ]
        : [
            { title: { contains: query.q } },
            { shortDescription: { contains: query.q } },
            { description: { contains: query.q } },
            { seller: { shopName: { contains: query.q } } },
          ];
      where.AND = [...(where.AND ?? []), { OR: searchFields }];
    }

    if (query.technology && query.technology !== "all") {
      const technology = this.normalizeTechnology(query.technology);
      // `technologies` is a JSON array.  Use the database JSON operator so
      // filtering, counting and paging all happen in SQL instead of loading
      // every candidate into the application process.  Keep a few legacy
      // spellings (for example Next.js/next-js) compatible with existing data.
      where.AND = [
        ...(where.AND ?? []),
        {
          OR: this.technologyCandidates(query.technology, technology).map(
            (value) => ({ technologies: { array_contains: [value] } }),
          ),
        },
      ];
    }

    const orderBy = this.orderBy(query.sort);
    const findManyArgs: Prisma.ProductFindManyArgs = {
      where,
      ...(query.compact
        ? { select: this.productSearchSelect() }
        : { include: this.productInclude() }),
      orderBy,
      skip,
      take: limit,
    };
    const [items, total] = await Promise.all([
      this.prisma.product.findMany(findManyArgs),
      this.prisma.product.count({ where }),
    ]);

    return this.paginate(
      items.map((item) =>
        query.compact
          ? this.serializeCompactProduct(item)
          : this.serializePublicProduct(item),
      ),
      total,
      page,
      limit,
    );
  }

  async searchPublicProducts(
    query: string,
    limit: number,
  ): Promise<PublicProductLookupSummary[]> {
    const normalizedQuery = query.trim().replace(/\s+/g, " ");
    const boundedLimit = Math.min(Math.max(Math.trunc(limit), 1), 10);
    const products = await this.prisma.product.findMany({
      where: {
        ...this.publicProductWhere(),
        OR: [
          { title: { contains: normalizedQuery } },
          { shortDescription: { contains: normalizedQuery } },
          { description: { contains: normalizedQuery } },
          { seller: { shopName: { contains: normalizedQuery } } },
        ],
      },
      select: PUBLIC_PRODUCT_LOOKUP_SELECT,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: boundedLimit,
    });

    return products.map((product) => this.serializePublicLookup(product));
  }

  async findPublicProductBySlug(
    slug: string,
  ): Promise<PublicProductLookupDetail | null> {
    const product = await this.prisma.product.findFirst({
      where: {
        ...this.publicProductWhere(),
        slug,
      },
      select: PUBLIC_PRODUCT_DETAIL_SELECT,
    });

    return product ? this.serializePublicLookupDetail(product) : null;
  }

  async getPublicProductAvailability(
    slug: string,
  ): Promise<PublicProductAvailabilityResult | null> {
    const product = await this.prisma.product.findFirst({
      where: {
        ...this.publicProductWhere(),
        slug,
      },
      select: PUBLIC_PRODUCT_LOOKUP_SELECT,
    });

    if (!product) return null;
    return {
      id: product.id,
      slug: product.slug,
      title: product.title,
      availability: this.publicProductAvailability(product),
    };
  }

  async findBySlug(slug: string) {
    await this.couponsService.expireReservations();
    const now = new Date();
    const couponWhere = this.publicCouponWhere(now);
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
          where: couponWhere,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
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
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 5,
        },
      },
    });
    if (!product) throw new NotFoundException("Không tìm thấy sản phẩm.");
    const couponsTotal = await this.prisma.coupon.count({
      where: { ...couponWhere, productId: product.id },
    });
    return {
      ...this.serializePublicProduct({ ...product, couponsTotal }),
      reviews: product.reviews.map((review) => this.serializeReview(review)),
    };
  }

  async listPublicCouponsPage(productId: string, query: OrderQueryDto = {}) {
    await this.couponsService.expireReservations();
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        deletedAt: null,
        status: ProductStatus.approved,
        seller: {
          deletedAt: null,
          status: SellerStatus.approved,
          user: { status: UserStatus.active },
        },
      },
      select: { id: true },
    });
    if (!product) throw new NotFoundException("Không tìm thấy sản phẩm.");
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = this.publicCouponWhere(new Date(), productId);
    const [coupons, total] = await Promise.all([
      this.prisma.coupon.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.coupon.count({ where }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items: coupons
        .filter((coupon) => !this.couponsService.availabilityError(coupon))
        .map((coupon) => this.couponsService.serializeCoupon(coupon)),
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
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
      currentProductFile: {
        select: { version: true, changelog: true, publishedAt: true },
      },
    };
  }

  private publicProductWhere(): Prisma.ProductWhereInput {
    return {
      deletedAt: null,
      status: ProductStatus.approved,
      seller: {
        deletedAt: null,
        status: SellerStatus.approved,
        user: { status: UserStatus.active },
      },
    };
  }

  private serializePublicLookup(
    product: PublicProductLookupRecord,
  ): PublicProductLookupSummary {
    return {
      id: product.id,
      slug: product.slug,
      title: product.title,
      shortDescription: product.shortDescription,
      price: Number(product.price),
      currency: "VND",
      availability: this.publicProductAvailability(product),
      category: product.category,
      seller: product.seller,
      currentVersion: product.currentProductFile?.version ?? null,
    };
  }

  private serializePublicLookupDetail(
    product: PublicProductDetailRecord,
  ): PublicProductLookupDetail {
    return {
      ...this.serializePublicLookup(product),
      description: product.description,
      demoUrl: product.demoUrl,
      technologies: Array.isArray(product.technologies)
        ? product.technologies.filter(
            (technology): technology is string =>
              typeof technology === "string",
          )
        : [],
    };
  }

  private publicProductAvailability(
    product: PublicProductLookupRecord,
  ): PublicProductAvailability {
    const current = product.currentProductFile;
    return current &&
      current.productId === product.id &&
      !current.deletedAt &&
      Boolean(current.version) &&
      Boolean(current.publishedAt)
      ? "AVAILABLE"
      : "UNAVAILABLE";
  }

  private productSearchSelect() {
    return {
      id: true,
      title: true,
      slug: true,
      shortDescription: true,
      price: true,
      category: { select: { id: true, name: true, slug: true } },
      seller: { select: { id: true, shopName: true, slug: true } },
      images: {
        orderBy: [
          { isThumbnail: "desc" as const },
          { sortOrder: "asc" as const },
          { id: "asc" as const },
        ],
        take: 1,
        select: { url: true },
      },
    };
  }

  private publicCouponWhere(now: Date, productId?: string) {
    return {
      ...(productId ? { productId } : {}),
      isPublic: true,
      isActive: true,
      deletedAt: null,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
    };
  }

  private orderBy(sort = "latest"): any {
    if (sort === "price_asc") return [{ price: "asc" }, { id: "asc" }];
    if (sort === "price_desc") return [{ price: "desc" }, { id: "desc" }];
    if (sort === "best_selling")
      return [{ salesCount: "desc" }, { id: "desc" }];
    if (sort === "highest_rating")
      return [{ averageRating: "desc" }, { id: "desc" }];
    if (sort === "most_reviewed")
      return [{ reviewCount: "desc" }, { id: "desc" }];
    return [{ createdAt: "desc" }, { id: "desc" }];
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

  private serializeCompactProduct(product: any) {
    return {
      id: product.id,
      title: product.title,
      slug: product.slug,
      shortDescription: product.shortDescription,
      price: Number(product.price),
      image: product.images?.[0]?.url ?? "/placeholder-product.png",
      category: product.category,
      seller: product.seller,
    };
  }

  private serializePublicProduct(product: any) {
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
      currentVersion: product.currentProductFile
        ? {
            version: product.currentProductFile.version,
            changelog: product.currentProductFile.changelog,
            publishedAt: product.currentProductFile.publishedAt,
          }
        : null,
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
            .map((coupon: any) => this.couponsService.serializeCoupon(coupon))
        : undefined,
      ...(product.couponsTotal === undefined
        ? {}
        : { couponsTotal: product.couponsTotal }),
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

  private technologyCandidates(raw: string, normalized: string) {
    const values = new Set<string>([raw.trim(), normalized]);
    const display = raw
      .trim()
      .split(/[\s_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
    if (display) values.add(display);
    if (normalized.endsWith("js")) {
      const stem = normalized.slice(0, -2);
      values.add(`${stem}.js`);
      values.add(`${stem}-js`);
      values.add(`${stem.charAt(0).toUpperCase()}${stem.slice(1)}.js`);
    }
    return Array.from(values).filter(Boolean);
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
