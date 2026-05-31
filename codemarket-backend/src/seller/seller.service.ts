import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrderStatus, ProductStatus, RoleName, SellerStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { mkdirSync, writeFileSync } from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSellerProductDto } from './dto/create-seller-product.dto';
import { UpdateSellerProductDto } from './dto/update-seller-product.dto';
import { UpsertSellerProfileDto } from './dto/upsert-seller-profile.dto';

@Injectable()
export class SellerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async getProfile(userId: string) {
    return this.prisma.sellerProfile.findUnique({
      where: { userId },
    });
  }

  async upsertProfile(userId: string, dto: UpsertSellerProfileDto) {
    const slug = await this.makeUniqueSellerSlug(dto.shopName, userId);

    return this.prisma.sellerProfile.upsert({
      where: { userId },
      update: {
        shopName: dto.shopName,
        slug,
        bio: dto.bio,
        avatarUrl: dto.avatarUrl,
      },
      create: {
        userId,
        shopName: dto.shopName,
        slug,
        bio: dto.bio,
        avatarUrl: dto.avatarUrl,
        status: SellerStatus.pending,
      },
    });
  }

  async becomeSeller(userId: string, role: RoleName, dto: UpsertSellerProfileDto) {
    const sellerRole = await this.prisma.role.findUnique({
      where: { name: RoleName.seller },
      select: { id: true },
    });

    if (!sellerRole) {
      throw new NotFoundException('Seller role not found');
    }

    const profile = await this.upsertProfile(userId, dto);

    if (role === RoleName.user) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { roleId: sellerRole.id },
      });
    }

    return {
      profile,
      message: 'Seller profile created. Refresh auth session to continue.',
    };
  }

  async listProducts(userId: string, role: RoleName) {
    const seller = await this.requireSellerProfile(userId, role);

    const products = await this.prisma.product.findMany({
      where: {
        sellerId: seller.id,
        deletedAt: null,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        files: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return products.map((product) => this.serializeProduct(product));
  }

  async createProduct(userId: string, role: RoleName, dto: CreateSellerProductDto) {
    const seller = await this.requireSellerProfile(userId, role);

    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, deletedAt: null, isActive: true },
      select: { id: true },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    const slug = await this.makeUniqueProductSlug(dto.title);

    const product = await this.prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: dto.categoryId,
        title: dto.title,
        slug,
        shortDescription: dto.shortDescription,
        description: dto.description,
        price: dto.price,
        demoUrl: dto.demoUrl,
        technologies: dto.technologies ?? [],
        status: ProductStatus.draft,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: true,
        files: true,
      },
    });

    return this.serializeProduct(product);
  }

  async getProduct(userId: string, role: RoleName, productId: string) {
    const product = await this.findOwnedProduct(userId, role, productId);
    return this.serializeProduct(product);
  }

  async updateProduct(userId: string, role: RoleName, productId: string, dto: UpdateSellerProductDto) {
    const existingProduct = await this.findOwnedProduct(userId, role, productId);

    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, deletedAt: null, isActive: true },
      });
      if (!category) throw new NotFoundException('Category not found');
    }

    const product = await this.prisma.product.update({
      where: { id: productId },
      data: {
        categoryId: dto.categoryId,
        title: dto.title,
        shortDescription: dto.shortDescription,
        description: dto.description,
        price: dto.price,
        demoUrl: dto.demoUrl,
        technologies: dto.technologies,
        status: existingProduct.status,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: true,
        files: true,
      },
    });

    return this.serializeProduct(product);
  }

  async submitProduct(userId: string, role: RoleName, productId: string) {
    await this.findOwnedProduct(userId, role, productId);

    const product = await this.prisma.product.update({
      where: { id: productId },
      data: { status: ProductStatus.pending },
      include: { category: true, images: true, files: true },
    });

    return this.serializeProduct(product);
  }

  async hideProduct(userId: string, role: RoleName, productId: string) {
    await this.findOwnedProduct(userId, role, productId);

    const product = await this.prisma.product.update({
      where: { id: productId },
      data: { status: ProductStatus.hidden },
      include: { category: true, images: true, files: true },
    });

    return this.serializeProduct(product);
  }

  async showProduct(userId: string, role: RoleName, productId: string) {
    await this.findOwnedProduct(userId, role, productId);

    const product = await this.prisma.product.update({
      where: { id: productId },
      data: { status: ProductStatus.pending },
      include: { category: true, images: true, files: true },
    });

    return this.serializeProduct(product);
  }

  async softDeleteProduct(userId: string, role: RoleName, productId: string) {
    await this.findOwnedProduct(userId, role, productId);

    await this.prisma.product.update({
      where: { id: productId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Product deleted' };
  }

  async uploadImage(userId: string, role: RoleName, productId: string, file: any) {
    await this.findOwnedProduct(userId, role, productId);
    if (!file) throw new BadRequestException('Image is required');
    this.assertFileSize(file, Number(this.configService.get<string>('MAX_IMAGE_UPLOAD_BYTES') ?? 2 * 1024 * 1024));
    if (!file.mimetype?.startsWith('image/')) throw new BadRequestException('Only image files are allowed');

    const stored = this.storeFile(file, this.imageDir(), ['.jpg', '.jpeg', '.png', '.webp']);

    const image = await this.prisma.productImage.create({
      data: {
        productId,
        url: `/uploads/images/${stored.fileName}`,
        path: stored.relativePath,
        altText: file.originalname,
        isThumbnail: true,
      },
    });

    return image;
  }

  async uploadSourceFile(userId: string, role: RoleName, productId: string, file: any) {
    await this.findOwnedProduct(userId, role, productId);
    if (!file) throw new BadRequestException('Source file is required');
    this.assertFileSize(file, Number(this.configService.get<string>('MAX_SOURCE_UPLOAD_BYTES') ?? 50 * 1024 * 1024));

    const stored = this.storeFile(file, this.fileDir(), ['.zip', '.rar']);

    return this.prisma.productFile.create({
      data: {
        productId,
        originalName: file.originalname,
        fileName: stored.fileName,
        fileExt: stored.ext,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size,
        path: stored.relativePath,
        isActive: true,
      },
    });
  }

  async listOrders(userId: string, role: RoleName) {
    const seller = await this.requireSellerProfile(userId, role);

    const orders = await this.prisma.order.findMany({
      where: {
        deletedAt: null,
        items: { some: { sellerId: seller.id } },
      },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        items: {
          where: { sellerId: seller.id },
          include: { product: { select: { id: true, title: true, slug: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      total: order.items.reduce((sum, item) => sum + Number(item.totalPrice), 0),
      createdAt: order.createdAt,
      paidAt: order.paidAt,
      user: order.user,
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productTitle: item.productTitle,
        productSlug: item.productSlug,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        totalPrice: Number(item.totalPrice),
      })),
    }));
  }

  async getOrder(userId: string, role: RoleName, orderId: string) {
    const orders = await this.listOrders(userId, role);
    const order = orders.find((item) => item.id === orderId);
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async getRevenue(userId: string, role: RoleName) {
    const seller = await this.requireSellerProfile(userId, role);

    const items = await this.prisma.orderItem.findMany({
      where: {
        sellerId: seller.id,
        order: { status: OrderStatus.paid, deletedAt: null },
      },
      include: {
        order: { select: { paidAt: true, createdAt: true } },
        product: { select: { id: true, title: true, slug: true } },
      },
    });

    const monthlyMap = new Map<string, number>();
    const productMap = new Map<string, { productId: string; title: string; slug: string; sales: number; revenue: number }>();

    for (const item of items) {
      const date = item.order.paidAt ?? item.order.createdAt;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const revenue = Number(item.totalPrice);
      monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + revenue);

      const current = productMap.get(item.productId) ?? {
        productId: item.productId,
        title: item.productTitle,
        slug: item.productSlug,
        sales: 0,
        revenue: 0,
      };
      current.sales += item.quantity;
      current.revenue += revenue;
      productMap.set(item.productId, current);
    }

    return {
      totalRevenue: items.reduce((sum, item) => sum + Number(item.totalPrice), 0),
      totalSales: items.reduce((sum, item) => sum + item.quantity, 0),
      orderItemCount: items.length,
      monthlyRevenue: Array.from(monthlyMap.entries())
        .map(([month, revenue]) => ({ month, revenue }))
        .sort((a, b) => a.month.localeCompare(b.month)),
      topProducts: Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    };
  }

  async listReviews(userId: string, role: RoleName) {
    const seller = await this.requireSellerProfile(userId, role);
    const reviews = await this.prisma.review.findMany({
      where: { deletedAt: null, product: { sellerId: seller.id } },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        product: { select: { id: true, title: true, slug: true, averageRating: true, reviewCount: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return reviews.map((review) => ({
      ...review,
      product: {
        ...review.product,
        averageRating: Number(review.product.averageRating),
      },
    }));
  }

  private async requireSellerProfile(userId: string, role: RoleName) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
    });

    if (!seller) {
      if (role === RoleName.admin) {
        throw new NotFoundException('Admin needs a seller profile for seller scoped APIs');
      }
      throw new NotFoundException('Seller profile not found');
    }

    return seller;
  }

  private async findOwnedProduct(userId: string, role: RoleName, productId: string) {
    const seller = await this.requireSellerProfile(userId, role);
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        sellerId: seller.id,
        deletedAt: null,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        files: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' } },
      },
    });

    if (!product) {
      throw new ForbiddenException('Product not found or not owned by seller');
    }

    return product;
  }

  private serializeProduct(product: any) {
    return {
      ...product,
      price: Number(product.price),
      averageRating: Number(product.averageRating),
      images: product.images ?? [],
      files: product.files ?? [],
    };
  }

  private async makeUniqueSellerSlug(shopName: string, userId: string) {
    const base = this.slugify(shopName);
    const existing = await this.prisma.sellerProfile.findFirst({
      where: {
        slug: base,
        userId: { not: userId },
      },
    });
    if (existing) throw new ConflictException('Shop name already exists');
    return base;
  }

  private async makeUniqueProductSlug(title: string) {
    const base = this.slugify(title);
    let slug = base;
    let index = 1;
    while (await this.prisma.product.findUnique({ where: { slug } })) {
      slug = `${base}-${index}`;
      index += 1;
    }
    return slug;
  }

  private slugify(value: string) {
    return value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private imageDir() {
    return this.configService.get<string>('UPLOAD_IMAGE_DIR') ?? 'uploads/images';
  }

  private fileDir() {
    return this.configService.get<string>('UPLOAD_FILE_DIR') ?? 'uploads/files';
  }

  private storeFile(file: any, targetDir: string, allowedExts: string[]) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExts.includes(ext)) {
      throw new BadRequestException(`Only ${allowedExts.join(', ')} files are allowed`);
    }

    mkdirSync(targetDir, { recursive: true });
    const fileName = `${Date.now()}-${randomBytes(8).toString('hex')}${ext}`;
    const relativePath = path.join(targetDir, fileName).replace(/\\/g, '/');
    writeFileSync(relativePath, file.buffer);

    return { fileName, relativePath, ext };
  }

  private assertFileSize(file: any, maxBytes: number) {
    if (file.size > maxBytes) {
      throw new BadRequestException(`File too large. Max ${maxBytes} bytes`);
    }
  }
}
