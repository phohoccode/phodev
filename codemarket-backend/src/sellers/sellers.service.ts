import { Injectable, NotFoundException } from "@nestjs/common";
import { ProductStatus, SellerStatus, UserStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SellerProductsQueryDto } from "./dto/seller-products-query.dto";

@Injectable()
export class SellersService {
  constructor(private readonly prisma: PrismaService) {}

  async findPublicProfile(slug: string) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: {
        slug,
        deletedAt: null,
        status: SellerStatus.approved,
        user: { status: UserStatus.active },
      },
      include: {
        products: {
          where: { status: ProductStatus.approved, deletedAt: null },
          select: {
            id: true,
            averageRating: true,
            salesCount: true,
          },
        },
      },
    });

    if (!seller) throw new NotFoundException("Không tìm thấy người bán.");

    const totalProducts = seller.products.length;
    const totalSales = seller.products.reduce(
      (sum, item) => sum + item.salesCount,
      0,
    );
    const averageRating = totalProducts
      ? seller.products.reduce(
          (sum, item) => sum + Number(item.averageRating),
          0,
        ) / totalProducts
      : 0;

    return {
      id: seller.id,
      shopName: seller.shopName,
      displayName: seller.shopName,
      slug: seller.slug,
      bio: seller.bio,
      avatarUrl: seller.avatarUrl,
      totalProducts,
      averageRating: Number(averageRating.toFixed(2)),
      totalSales,
      joinedAt: seller.createdAt,
    };
  }

  async findPublicProducts(slug: string, query: SellerProductsQueryDto) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: {
        slug,
        deletedAt: null,
        status: SellerStatus.approved,
        user: { status: UserStatus.active },
      },
      select: { id: true },
    });

    if (!seller) throw new NotFoundException("Không tìm thấy người bán.");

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

  private orderBy(sort = "latest", order?: "asc" | "desc"): any {
    if (sort === "price_asc") return { price: "asc" };
    if (sort === "price_desc") return { price: "desc" };
    if (sort === "best_selling") return { salesCount: order ?? "desc" };
    if (sort === "highest_rating") return { averageRating: order ?? "desc" };
    if (sort === "most_reviewed") return { reviewCount: order ?? "desc" };
    return { createdAt: order ?? "desc" };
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
