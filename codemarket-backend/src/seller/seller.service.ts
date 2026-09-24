import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream, existsSync, statSync } from 'fs';
import * as path from 'path';
import type { Readable } from 'stream';
import { DisputeStatus, OrderStatus, Prisma, ProductStatus, RoleName, SellerStatus } from '@prisma/client';
import { DEFAULT_MAX_PRODUCT_PRICE, DEFAULT_MIN_PRODUCT_PRICE, formatVnd } from '../common/config/product-price.config';
import { compareProductVersions } from '../common/product-version.util';
import { PrismaService } from '../prisma/prisma.service';
import { CouponsService } from '../coupons/coupons.service';
import { StorageService } from '../storage/storage.service';
import { StorageCleanupService } from '../storage/storage-cleanup.service';
import type { StorageObject } from '../storage/storage.interface';
import { CreateSellerProductDto } from './dto/create-seller-product.dto';
import { CreateProductVersionDto } from './dto/create-product-version.dto';
import { CreateProductSourceUploadSessionDto } from './dto/create-product-source-upload-session.dto';
import { FinalizeProductVersionDto } from './dto/finalize-product-version.dto';
import { UpdateSellerProductDto } from './dto/update-seller-product.dto';
import { UpsertSellerProfileDto } from './dto/upsert-seller-profile.dto';
import { OrderQueryDto } from '../orders/dto/order-query.dto';
import { ReviewQueryDto } from '../reviews/dto/review-query.dto';
import { ProductVersionHistoryQueryDto } from '../common/dto/product-version-history-query.dto';
import { SellerRankingService } from '../sellers/seller-ranking.service';
import {
  decodeProductVersionHistoryCursor,
  productVersionHistoryCursorPage,
  productVersionHistoryCursorWhere,
} from '../common/pagination/product-version-history-cursor';
import { DatabaseObservabilityService } from '../common/database/database-observability.service';

type ProductAssetFiles = {
  sourceFile?: any;
  demoImages?: any[];
};

type UploadRequestTiming = {
  requestId?: string;
  requestStartedAtNs?: bigint;
};

const ADMIN_HIDDEN_PRODUCT_MESSAGE = 'Sản phẩm đã bị quản trị viên ẩn và không thể tự hiển thị hoặc gửi duyệt lại.';
const PRODUCT_SOURCE_EXTENSIONS = ['.zip', '.rar'];
const PRODUCT_SOURCE_MIME_TYPES = [
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.rar',
  'application/x-rar-compressed',
  'application/octet-stream',
];

export function sellerRevenueWindowStart(now = new Date()) {
  const start = new Date(now);
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCMonth(start.getUTCMonth() - 11);
  return start;
}

@Injectable()
export class SellerService {
  private readonly logger = new Logger(SellerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly storageService: StorageService,
    private readonly couponsService: CouponsService,
    @Optional()
    private readonly storageCleanupService?: StorageCleanupService,
    @Optional()
    private readonly sellerRankingService?: SellerRankingService,
    @Optional()
    private readonly databaseObservability?: DatabaseObservabilityService,
  ) {}

  async getProfile(userId: string) {
    return this.prisma.sellerProfile.findUnique({
      where: { userId },
    });
  }

  async actionCounts(userId: string, role: RoleName) {
    const seller = await this.requireSellerProfile(userId, role);
    const [disputes, productsNeedAttention] = await Promise.all([
      this.prisma.dispute.count({
        where: {
          sellerId: seller.id,
          status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
        },
      }),
      this.prisma.product.count({
        where: {
          sellerId: seller.id,
          deletedAt: null,
          status: ProductStatus.rejected,
        },
      }),
    ]);

    return { disputes, productsNeedAttention };
  }

  async upsertProfile(userId: string, dto: UpsertSellerProfileDto) {
    const slug = await this.makeUniqueSellerSlug(dto.shopName, userId);

    return this.prisma.sellerProfile.upsert({
      where: { userId },
      update: {
        shopName: dto.shopName,
        slug,
        bio: dto.bio,
      },
      create: {
        userId,
        shopName: dto.shopName,
        slug,
        bio: dto.bio,
        status: SellerStatus.pending,
      },
    });
  }

  async becomeSeller(userId: string, role: RoleName, dto: UpsertSellerProfileDto, avatar?: any) {
    const sellerRole = await this.prisma.role.findUnique({
      where: { name: RoleName.seller },
      select: { id: true },
    });

    if (!sellerRole) {
      throw new NotFoundException('Không tìm thấy vai trò người bán.');
    }

    let profile = await this.upsertProfile(userId, dto);

    if (avatar) {
      profile = await this.uploadSellerAvatar(profile.id, avatar);
    }

    if (role === RoleName.user) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { roleId: sellerRole.id },
      });
    }

    return {
      profile,
      message: 'Đã tạo hồ sơ người bán. Vui lòng làm mới phiên đăng nhập để tiếp tục.',
    };
  }

  async uploadProfileAvatar(userId: string, role: RoleName, file: any) {
    const seller = await this.requireSellerProfile(userId, role);
    if (!file) throw new BadRequestException('Vui lòng chọn ảnh đại diện.');
    return this.uploadSellerAvatar(seller.id, file);
  }

  private async uploadSellerAvatar(sellerId: string, file: any) {
    const previous = await this.prisma.sellerProfile.findUniqueOrThrow({
      where: { id: sellerId },
      select: { avatarBucket: true, avatarStorageKey: true },
    });
    const stored = await this.storageService.uploadPublicImage(file, {
      keyPrefix: `sellers/${sellerId}/avatar`,
      allowedExts: ['.jpg', '.jpeg', '.png', '.webp'],
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      maxSizeBytes: this.maxUploadBytes('MAX_IMAGE_SIZE_MB', 2),
    });

    let updated;
    try {
      updated = await this.prisma.sellerProfile.update({
        where: { id: sellerId },
        data: {
          avatarUrl: stored.url,
          avatarBucket: stored.bucket,
          avatarStorageKey: stored.key,
        },
      });
    } catch (error) {
      await this.cleanupStorageObject(stored, 'seller_profile', sellerId, 'avatar_db_persistence_failed');
      throw error;
    }

    if (
      previous.avatarBucket &&
      previous.avatarStorageKey &&
      (previous.avatarBucket !== stored.bucket || previous.avatarStorageKey !== stored.key)
    ) {
      await this.cleanupStorageObject(
        {
          bucket: previous.avatarBucket,
          key: previous.avatarStorageKey,
        },
        'seller_profile',
        sellerId,
        'avatar_replaced',
      );
    }

    return updated;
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
        currentProductFile: true,
        files: {
          where: { isActive: true, deletedAt: null },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return products.map((product) => this.serializeProduct(product));
  }

  async listProductsPage(userId: string, role: RoleName, query: OrderQueryDto) {
    const seller = await this.requireSellerProfile(userId, role);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { sellerId: seller.id, deletedAt: null };
    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: [{ isThumbnail: 'desc' }, { sortOrder: 'asc' }] },
          currentProductFile: true,
          files: {
            where: { isActive: true, deletedAt: null },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    return this.paginate(
      products.map((product) => this.serializeProduct(product)),
      total,
      page,
      limit,
    );
  }

  async createProductSourceUploadSession(
    userId: string,
    role: RoleName,
    dto: CreateProductSourceUploadSessionDto,
    productId?: string,
  ) {
    const startedAt = performance.now();
    const seller = await this.requireSellerProfile(userId, role);
    if (productId) {
      const product = await this.findOwnedProduct(userId, role, productId);
      this.assertVersionPublishAllowed(product.status);
    }
    const validatedAt = performance.now();
    const session = await this.storageService.createPrivateUploadSession({
      keyPrefix: `products/source-uploads/${seller.id}`,
      fileName: dto.fileName,
      fileSize: dto.fileSize,
      mimeType: dto.mimeType || 'application/octet-stream',
      context: productId ? `product:${productId}` : 'new-product',
      allowedExts: PRODUCT_SOURCE_EXTENSIONS,
      allowedMimeTypes: PRODUCT_SOURCE_MIME_TYPES,
      maxSizeBytes: this.maxUploadBytes('MAX_SOURCE_FILE_SIZE_MB', 50),
    });
    const completedAt = performance.now();
    this.logger.debug(
      JSON.stringify({
        event: 'product_source_upload_session_created',
        productId: productId ?? null,
        sizeBytes: dto.fileSize,
        validationMs: Math.round(validatedAt - startedAt),
        presignMs: Math.round(completedAt - validatedAt),
        totalMs: Math.round(completedAt - startedAt),
      }),
    );
    return session;
  }

  async createProduct(
    userId: string,
    role: RoleName,
    dto: CreateSellerProductDto,
    files: ProductAssetFiles = {},
    requestTiming: UploadRequestTiming = {},
  ) {
    const serviceStartedAt = performance.now();
    const seller = await this.requireSellerProfile(userId, role);
    this.validateProductPrice(dto.price);
    this.validateProductAssets(files, {
      requireSourceFile: !dto.sourceUploadId,
      existingImageCount: 0,
    });
    const initialCoupon = dto.initialCoupon
      ? this.couponsService.prepareCouponData(dto.initialCoupon, dto.price)
      : null;

    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, deletedAt: null, isActive: true },
      select: { id: true },
    });

    if (!category) {
      throw new NotFoundException('Không tìm thấy danh mục.');
    }

    const slug = await this.makeUniqueProductSlug(dto.title);
    const uploadedObjects: Array<{ bucket: string; key: string }> = [];

    try {
      const sourceStartedAt = performance.now();
      const [uploadedImages, uploadedSource] = await Promise.all([
        this.uploadProductImages(files.demoImages ?? [], `products/${slug}/images`, uploadedObjects),
        dto.sourceUploadId
          ? this.verifyDirectProductSource(seller.id, dto.sourceUploadId, 'new-product')
          : this.uploadProductSourceFile(files.sourceFile, `products/${slug}/files`, uploadedObjects),
      ]);
      const sourceCompletedAt = performance.now();
      if (dto.sourceUploadId) {
        uploadedObjects.push({
          bucket: uploadedSource.bucket,
          key: uploadedSource.key,
        });
      }

      const transactionStartedAt = performance.now();
      const productId = await this.prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            sellerId: seller.id,
            categoryId: dto.categoryId,
            title: dto.title,
            slug,
            shortDescription: dto.shortDescription,
            description: dto.description,
            price: dto.price,
            demoUrl: dto.demoUrl,
            technologies: this.normalizeTechnologies(dto.technologies),
            status: ProductStatus.draft,
          },
        });

        if (initialCoupon) {
          await tx.coupon.create({
            data: {
              ...initialCoupon,
              productId: created.id,
            },
          });
        }

        const initialFile = await tx.productFile.create({
          data: {
            productId: created.id,
            originalName: uploadedSource.originalName,
            fileName: uploadedSource.key.split('/').pop() ?? uploadedSource.key,
            fileExt: uploadedSource.ext,
            mimeType: uploadedSource.mimeType,
            size: uploadedSource.size,
            path: uploadedSource.key,
            storageDriver: uploadedSource.driver,
            bucket: uploadedSource.bucket,
            storageKey: uploadedSource.key,
            version: '1.0.0',
            changelog: 'Phiên bản đầu tiên.',
            isActive: true,
            publishedAt: null,
          },
        });

        await tx.product.update({
          where: { id: created.id },
          data: { currentProductFileId: initialFile.id },
        });

        if (uploadedImages.length) {
          await tx.productImage.createMany({
            data: uploadedImages.map((stored, index) => ({
              productId: created.id,
              url: stored.url ?? this.storageService.getPublicImageUrl(stored.key),
              path: stored.key,
              storageDriver: stored.driver,
              bucket: stored.bucket,
              storageKey: stored.key,
              originalName: stored.originalName,
              mimeType: stored.mimeType,
              size: stored.size,
              altText: stored.originalName,
              sortOrder: index,
              isThumbnail: index === 0,
            })),
          });
        }

        return created.id;
      });
      const transactionCompletedAt = performance.now();

      uploadedObjects.length = 0;

      const product = await this.prisma.product.findUniqueOrThrow({
        where: { id: productId },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: true,
          currentProductFile: true,
          files: {
            where: { isActive: true, deletedAt: null },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          },
        },
      });

      const completedAt = performance.now();
      this.logProductSourceTiming({
        event: 'product_initial_source_upload_timing',
        requestTiming,
        serviceStartedAt,
        sourceStartedAt,
        sourceCompletedAt,
        transactionStartedAt,
        transactionCompletedAt,
        completedAt,
        transport: dto.sourceUploadId ? 'direct_r2' : 'backend_proxy',
        sizeBytes: uploadedSource.size,
      });
      return this.serializeProduct(product);
    } catch (error) {
      await this.cleanupUploadedObjects(uploadedObjects);
      throw error;
    }
  }

  async getProduct(userId: string, role: RoleName, productId: string) {
    const product = await this.findOwnedProduct(userId, role, productId);
    return this.serializeProduct(product);
  }

  async getActiveSource(userId: string, _role: RoleName, productId: string) {
    const activeSource = await this.findOwnedActiveSource(userId, productId);
    return activeSource ? this.serializeProductFile(activeSource, activeSource.id) : null;
  }

  async listProductVersions(userId: string, role: RoleName, productId: string) {
    const product = await this.findOwnedProduct(userId, role, productId);
    const versions = await this.prisma.productFile.findMany({
      where: {
        productId,
        version: { not: null },
        deletedAt: null,
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });

    return versions.map((version) => this.serializeProductFile(version, product.currentProductFileId));
  }

  async listProductVersionsPage(
    userId: string,
    _role: RoleName,
    productId: string,
    query: ProductVersionHistoryQueryDto,
  ) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        deletedAt: null,
        seller: { userId },
      },
      select: { currentProductFileId: true },
    });
    if (!product) {
      throw new ForbiddenException('Không tìm thấy sản phẩm hoặc sản phẩm không thuộc quyền quản lý của bạn.');
    }

    const limit = query.limit ?? 10;
    const cursor = decodeProductVersionHistoryCursor(query.cursor, productId);
    const afterCursor = productVersionHistoryCursorWhere(cursor);
    const where: Prisma.ProductFileWhereInput = {
      productId,
      version: { not: null },
      deletedAt: null,
      ...(product.currentProductFileId
        ? { id: { not: product.currentProductFileId } }
        : {}),
      ...(afterCursor ? { AND: [afterCursor] } : {}),
    };
    const rows = await this.prisma.productFile.findMany({
      where,
      select: {
        id: true,
        originalName: true,
        fileExt: true,
        mimeType: true,
        size: true,
        version: true,
        changelog: true,
        isActive: true,
        publishedAt: true,
        createdAt: true,
        updatedAt: true,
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
      items: page.items.map((version) =>
        this.serializeProductFile(version, product.currentProductFileId),
      ),
    };
  }

  async createProductVersion(
    userId: string,
    role: RoleName,
    productId: string,
    dto: CreateProductVersionDto,
    file: any,
    requestTiming: UploadRequestTiming = {},
  ) {
    const serviceStartedAt = performance.now();
    const ownedProduct = await this.findOwnedProduct(userId, role, productId);
    this.assertVersionPublishAllowed(ownedProduct.status);

    const uploadedObjects: Array<{ bucket: string; key: string }> = [];
    try {
      const sourceStartedAt = performance.now();
      const stored = await this.uploadProductSourceFile(
        file,
        `products/${productId}/versions/${dto.version}`,
        uploadedObjects,
      );
      const sourceCompletedAt = performance.now();
      const transactionStartedAt = performance.now();
      const created = await this.persistProductVersion(ownedProduct.sellerId, productId, dto, stored);
      if (ownedProduct.status === ProductStatus.approved) {
        this.sellerRankingService?.invalidateCache();
      }
      const transactionCompletedAt = performance.now();

      uploadedObjects.length = 0;
      this.logger.log(
        JSON.stringify({
          event: 'product_version_created',
          productId,
          productFileId: created.id,
          version: created.version,
        }),
      );
      this.logProductSourceTiming({
        event: 'product_version_source_upload_timing',
        requestTiming,
        serviceStartedAt,
        sourceStartedAt,
        sourceCompletedAt,
        transactionStartedAt,
        transactionCompletedAt,
        completedAt: performance.now(),
        transport: 'backend_proxy',
        sizeBytes: stored.size,
      });
      return this.serializeProductFile(created, created.id);
    } catch (error) {
      await this.cleanupUploadedObjects(uploadedObjects);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Phiên bản ${dto.version} đã tồn tại cho sản phẩm này.`);
      }
      throw error;
    }
  }

  async finalizeProductVersion(userId: string, role: RoleName, productId: string, dto: FinalizeProductVersionDto) {
    const startedAt = performance.now();
    const ownedProduct = await this.findOwnedProduct(userId, role, productId);
    const validatedAt = performance.now();
    const stored = await this.verifyDirectProductSource(ownedProduct.sellerId, dto.uploadId, `product:${productId}`);
    const verifiedAt = performance.now();
    let persisted = false;
    try {
      const created = await this.persistProductVersion(ownedProduct.sellerId, productId, dto, stored);
      if (ownedProduct.status === ProductStatus.approved) {
        this.sellerRankingService?.invalidateCache();
      }
      persisted = true;
      const completedAt = performance.now();
      this.logger.log(
        JSON.stringify({
          event: 'product_source_upload_finalized',
          productId,
          productFileId: created.id,
          sizeBytes: stored.size,
          validationMs: Math.round(validatedAt - startedAt),
          r2VerifyMs: Math.round(verifiedAt - validatedAt),
          dbTransactionMs: Math.round(completedAt - verifiedAt),
          totalMs: Math.round(completedAt - startedAt),
        }),
      );
      return this.serializeProductFile(created, created.id);
    } catch (error) {
      if (!persisted) {
        await this.cleanupStorageObject(
          { bucket: stored.bucket, key: stored.key },
          'product_source_upload',
          productId,
          'finalize_failed',
        );
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Phiên bản ${dto.version} đã tồn tại cho sản phẩm này.`);
      }
      throw error;
    }
  }

  async prepareSourceDownload(
    userId: string,
    _role: RoleName,
    productId: string,
  ): Promise<{
    stream: Readable;
    fileName: string;
    mimeType: string;
    size: number;
  }> {
    const activeSource = await this.findOwnedActiveSource(userId, productId);
    if (!activeSource) {
      throw new NotFoundException('Không tìm thấy tệp nguồn đang hoạt động của sản phẩm.');
    }

    return this.prepareProductFileStream(activeSource);
  }

  async prepareVersionDownload(userId: string, _role: RoleName, productId: string, versionId: string) {
    const version = await this.findOwnedVersion(userId, productId, versionId);
    return this.prepareProductFileStream(version);
  }

  async updateProduct(
    userId: string,
    role: RoleName,
    productId: string,
    dto: UpdateSellerProductDto,
    files: ProductAssetFiles = {},
  ) {
    const existingProduct = await this.findOwnedProduct(userId, role, productId);

    if (files.sourceFile) {
      throw new BadRequestException('Tệp nguồn là bất biến theo phiên bản. Hãy tạo một phiên bản mới.');
    }

    if (dto.price !== undefined) {
      this.validateProductPrice(dto.price);
      const incompatibleCoupon = await this.prisma.coupon.findFirst({
        where: {
          productId,
          deletedAt: null,
          isActive: true,
          type: 'fixed',
          value: { gte: dto.price },
        },
        select: { code: true },
      });
      if (incompatibleCoupon) {
        throw new BadRequestException(`Giá mới phải lớn hơn mức giảm của mã ${incompatibleCoupon.code}.`);
      }
    }
    this.validateProductAssets(files, {
      requireSourceFile: false,
      existingImageCount: existingProduct.images?.length ?? 0,
    });

    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, deletedAt: null, isActive: true },
      });
      if (!category) throw new NotFoundException('Không tìm thấy danh mục.');
    }

    const uploadedObjects: Array<{ bucket: string; key: string }> = [];
    try {
      const uploadedImages = await this.uploadProductImages(
        files.demoImages ?? [],
        `products/${productId}/images`,
        uploadedObjects,
      );

      await this.prisma.$transaction(async (tx) => {
        if (uploadedImages.length) {
          const currentCount = existingProduct.images?.length ?? 0;
          await tx.productImage.createMany({
            data: uploadedImages.map((stored, index) => ({
              productId,
              url: stored.url ?? this.storageService.getPublicImageUrl(stored.key),
              path: stored.key,
              storageDriver: stored.driver,
              bucket: stored.bucket,
              storageKey: stored.key,
              originalName: stored.originalName,
              mimeType: stored.mimeType,
              size: stored.size,
              altText: stored.originalName,
              sortOrder: currentCount + index,
              isThumbnail: currentCount === 0 && index === 0,
            })),
          });
        }

        await tx.product.update({
          where: { id: productId },
          data: {
            categoryId: dto.categoryId,
            title: dto.title,
            shortDescription: dto.shortDescription,
            description: dto.description,
            price: dto.price,
            demoUrl: dto.demoUrl,
            technologies: dto.technologies === undefined ? undefined : this.normalizeTechnologies(dto.technologies),
          },
        });
      });

      uploadedObjects.length = 0;

      const product = await this.prisma.product.findUniqueOrThrow({
        where: { id: productId },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: true,
          currentProductFile: true,
          files: {
            where: { isActive: true, deletedAt: null },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          },
        },
      });

      return this.serializeProduct(product);
    } catch (error) {
      await this.cleanupUploadedObjects(uploadedObjects);
      throw error;
    }
  }

  async submitProduct(userId: string, role: RoleName, productId: string) {
    const existingProduct = await this.findOwnedProduct(userId, role, productId);
    this.assertSellerTransitionAllowed(
      existingProduct.status,
      [ProductStatus.draft, ProductStatus.rejected],
      'Chỉ có thể gửi duyệt sản phẩm ở trạng thái bản nháp hoặc đã bị từ chối.',
    );
    await this.assertProductHasActiveSourceFile(productId);

    const product = await this.transitionOwnedProduct(
      existingProduct,
      [ProductStatus.draft, ProductStatus.rejected],
      ProductStatus.pending,
      'Sản phẩm không còn ở trạng thái có thể gửi duyệt.',
    );

    return this.serializeProduct(product);
  }

  async hideProduct(userId: string, role: RoleName, productId: string) {
    const existingProduct = await this.findOwnedProduct(userId, role, productId);

    const product = await this.transitionOwnedProduct(
      existingProduct,
      [ProductStatus.pending, ProductStatus.approved, ProductStatus.rejected],
      ProductStatus.hidden,
      'Sản phẩm không còn ở trạng thái có thể ẩn.',
    );

    if (existingProduct.status === ProductStatus.approved) {
      this.sellerRankingService?.invalidateCache();
    }

    return this.serializeProduct(product);
  }

  async showProduct(userId: string, role: RoleName, productId: string) {
    const existingProduct = await this.findOwnedProduct(userId, role, productId);

    const product = await this.transitionOwnedProduct(
      existingProduct,
      [ProductStatus.hidden],
      ProductStatus.pending,
      'Sản phẩm không còn ở trạng thái có thể hiển thị lại.',
    );

    return this.serializeProduct(product);
  }

  async softDeleteProduct(userId: string, role: RoleName, productId: string) {
    const existingProduct = await this.findOwnedProduct(userId, role, productId);

    await this.prisma.product.update({
      where: { id: productId },
      data: { deletedAt: new Date() },
    });

    if (existingProduct.status === ProductStatus.approved) {
      this.sellerRankingService?.invalidateCache();
    }

    return { message: 'Đã xóa sản phẩm' };
  }

  async uploadImages(userId: string, role: RoleName, productId: string, files: any[]) {
    await this.findOwnedProduct(userId, role, productId);
    if (!files?.length) throw new BadRequestException('Vui lòng chọn ít nhất một ảnh demo');

    const currentCount = await this.prisma.productImage.count({
      where: { productId },
    });
    const maxProductImages = this.maxProductImages();
    if (currentCount + files.length > maxProductImages) {
      throw new BadRequestException(`Tối đa ${maxProductImages} ảnh cho mỗi sản phẩm`);
    }

    const uploadedObjects: Array<{ bucket: string; key: string }> = [];
    try {
      const uploaded = await this.uploadProductImages(files, `products/${productId}/images`, uploadedObjects);

      await this.prisma.$transaction(async (tx) => {
        await this.lockProductAssets(tx, productId);
        const authoritativeCount = await tx.productImage.count({
          where: { productId },
        });
        if (authoritativeCount + uploaded.length > maxProductImages) {
          throw new BadRequestException(`Tối đa ${maxProductImages} ảnh cho mỗi sản phẩm`);
        }

        await tx.productImage.createMany({
          data: uploaded.map((stored, index) => ({
            productId,
            url: stored.url ?? this.storageService.getPublicImageUrl(stored.key),
            path: stored.key,
            storageDriver: stored.driver,
            bucket: stored.bucket,
            storageKey: stored.key,
            originalName: stored.originalName,
            mimeType: stored.mimeType,
            size: stored.size,
            altText: stored.originalName,
            sortOrder: authoritativeCount + index,
            isThumbnail: authoritativeCount === 0 && index === 0,
          })),
        });
      });

      uploadedObjects.length = 0;
      return this.prisma.productImage.findMany({
        where: {
          productId,
          storageKey: { in: uploaded.map((object) => object.key) },
        },
        orderBy: { sortOrder: 'asc' },
      });
    } catch (error) {
      await this.cleanupUploadedObjects(uploadedObjects);
      throw error;
    }
  }

  async deleteImage(userId: string, role: RoleName, productId: string, imageId: string) {
    await this.findOwnedProduct(userId, role, productId);
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId },
    });

    if (!image) throw new NotFoundException('Không tìm thấy ảnh.');

    await this.prisma.productImage.delete({ where: { id: image.id } });
    if (image.bucket && image.storageKey) {
      await this.cleanupStorageObject(
        { bucket: image.bucket, key: image.storageKey },
        'product_image',
        image.id,
        'product_image_deleted',
      );
    }

    return { message: 'Đã xóa ảnh demo' };
  }

  async reorderImages(userId: string, role: RoleName, productId: string, imageIds: string[]) {
    await this.findOwnedProduct(userId, role, productId);
    if (!Array.isArray(imageIds) || !imageIds.length) {
      throw new BadRequestException('Danh sách ảnh không hợp lệ');
    }

    const images = await this.prisma.productImage.findMany({
      where: { productId, id: { in: imageIds } },
      select: { id: true },
    });
    if (images.length !== imageIds.length) {
      throw new BadRequestException('Danh sách ảnh chứa ảnh không thuộc sản phẩm');
    }

    await this.prisma.$transaction(
      imageIds.map((id, index) =>
        this.prisma.productImage.update({
          where: { id },
          data: { sortOrder: index, isThumbnail: index === 0 },
        }),
      ),
    );

    return this.prisma.productImage.findMany({
      where: { productId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async uploadSourceFile(userId: string, role: RoleName, productId: string, _file: any) {
    await this.findOwnedProduct(userId, role, productId);
    throw new BadRequestException(
      'Cách thay thế tệp này không còn được hỗ trợ. Hãy tạo phiên bản mới và ghi rõ nội dung thay đổi.',
    );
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
          include: {
            product: { select: { id: true, title: true, slug: true } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return orders.map((order) => this.serializeSellerOrder(order));
  }

  async listOrdersPage(userId: string, role: RoleName, query: OrderQueryDto) {
    const seller = await this.requireSellerProfile(userId, role);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { deletedAt: null, items: { some: { sellerId: seller.id } } };
    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, fullName: true } },
          items: {
            where: { sellerId: seller.id },
            include: {
              product: { select: { id: true, title: true, slug: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);
    return this.paginate(
      orders.map((order) => this.serializeSellerOrder(order)),
      total,
      page,
      limit,
    );
  }

  private serializeSellerOrder(
    order: any,
    options: { detail?: boolean } = {},
  ): any {
    const total = order.items.reduce(
      (sum: number, item: any) => sum + Number(item.totalPrice),
      0,
    );
    const baseItems = order.items.map((item: any) => ({
      id: item.id,
      productId: item.productId,
      productTitle: item.productTitle,
      productSlug: item.productSlug,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      totalPrice: Number(item.totalPrice),
      discountAmount: Number(item.discountAmount),
      couponCode: item.couponCode,
    }));
    const base = {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      total,
      createdAt: order.createdAt,
      paidAt: order.paidAt,
      user: order.user,
      items: baseItems,
    };

    if (!options.detail) return base;

    const disputes = (order.disputes ?? []).map((dispute: any) => ({
      id: dispute.id,
      orderItemId: dispute.orderItemId,
      reason: dispute.reason,
      status: dispute.status,
      createdAt: dispute.createdAt,
      resolvedAt: dispute.resolvedAt,
    }));
    const disputeByItem = new Map(
      disputes.map((dispute: any) => [dispute.orderItemId, dispute]),
    );
    const items = order.items.map((item: any) => ({
      ...baseItems.find((baseItem: any) => baseItem.id === item.id),
      purchasedVersion: item.productFile
        ? {
            id: item.productFile.id,
            version: item.productFile.version,
            publishedAt: item.productFile.publishedAt,
          }
        : null,
      currentVersion: item.product?.currentProductFile
        ? {
            id: item.product.currentProductFile.id,
            version: item.product.currentProductFile.version,
            publishedAt: item.product.currentProductFile.publishedAt,
          }
        : null,
      refund: item.refunds?.[0]
        ? {
            id: item.refunds[0].id,
            status: item.refunds[0].status,
            source: item.refunds[0].source,
            walletStatus: item.refunds[0].walletStatus,
            amount: Number(item.refunds[0].amount),
            requestedAt: item.refunds[0].requestedAt,
            completedAt: item.refunds[0].completedAt,
            failureReason: item.refunds[0].failureReason,
          }
        : null,
      dispute: disputeByItem.get(item.id) ?? null,
    }));
    const transactions = (order.sellerTransactions ?? []).map((transaction: any) => ({
      id: transaction.id,
      orderItemId: transaction.orderItemId,
      type: transaction.type,
      status: transaction.status,
      grossAmount: Number(transaction.grossAmount),
      platformFee: Number(transaction.platformFee),
      platformFeeRate: Number(transaction.platformFeeRate ?? 0),
      netAmount: Number(transaction.netAmount),
      availableAt: transaction.availableAt,
      releasedAt: transaction.releasedAt,
      createdAt: transaction.createdAt,
    }));
    const saleTransactions = transactions.filter(
      (transaction: any) => transaction.type === 'sale',
    );
    const sellerFinance = saleTransactions.length
      ? {
          grossAmount: saleTransactions.reduce(
            (sum: number, transaction: any) => sum + transaction.grossAmount,
            0,
          ),
          platformFee: saleTransactions.reduce(
            (sum: number, transaction: any) => sum + transaction.platformFee,
            0,
          ),
          netAmount: saleTransactions.reduce(
            (sum: number, transaction: any) => sum + transaction.netAmount,
            0,
          ),
          status: saleTransactions.length === 1 ? saleTransactions[0].status : 'multiple',
          transactions: saleTransactions,
        }
      : null;
    const timeline = [
      { key: 'order_created', at: order.createdAt },
      ...(order.paidAt ? [{ key: 'order_paid', at: order.paidAt }] : []),
      ...transactions.flatMap((transaction: any) => [
        { key: `transaction_${transaction.type}`, at: transaction.createdAt },
        ...(transaction.releasedAt
          ? [{ key: 'seller_transaction_released', at: transaction.releasedAt }]
          : []),
      ]),
      ...items.flatMap((item: any) => [
        ...(item.refund?.requestedAt
          ? [{ key: 'refund_requested', at: item.refund.requestedAt }]
          : []),
        ...(item.refund?.completedAt
          ? [{ key: 'refund_completed', at: item.refund.completedAt }]
          : []),
        ...(item.dispute?.createdAt
          ? [{ key: 'dispute_created', at: item.dispute.createdAt }]
          : []),
        ...(item.dispute?.resolvedAt
          ? [{ key: 'dispute_resolved', at: item.dispute.resolvedAt }]
          : []),
      ]),
    ].sort((left, right) => new Date(left.at).getTime() - new Date(right.at).getTime());

    return {
      ...base,
      items,
      sellerFinance,
      transactions,
      disputes,
      timeline,
    };
  }

  async getOrder(userId: string, role: RoleName, orderId: string) {
    const seller = await this.requireSellerProfile(userId, role);
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        deletedAt: null,
        items: { some: { sellerId: seller.id } },
      },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        items: {
          where: { sellerId: seller.id },
          include: {
            product: {
              select: {
                id: true,
                title: true,
                slug: true,
                currentProductFile: {
                  select: { id: true, version: true, publishedAt: true },
                },
              },
            },
            productFile: {
              select: { id: true, version: true, publishedAt: true },
            },
            refunds: {
              orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
              take: 1,
              select: {
                id: true,
                status: true,
                source: true,
                walletStatus: true,
                amount: true,
                requestedAt: true,
                completedAt: true,
                failureReason: true,
              },
            },
          },
        },
        sellerTransactions: {
          where: { sellerId: seller.id },
          select: {
            id: true,
            orderItemId: true,
            type: true,
            status: true,
            grossAmount: true,
            platformFee: true,
            platformFeeRate: true,
            netAmount: true,
            availableAt: true,
            releasedAt: true,
            createdAt: true,
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
        disputes: {
          where: { sellerId: seller.id },
          select: {
            id: true,
            orderItemId: true,
            reason: true,
            status: true,
            createdAt: true,
            resolvedAt: true,
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
    return this.serializeSellerOrder(order, { detail: true });
  }

  async getRevenue(userId: string, role: RoleName) {
    this.databaseObservability?.setRequestOperation('seller_revenue');
    const seller = await this.observeDb('seller_revenue.seller_scope', () =>
      this.requireSellerProfile(userId, role),
    );
    const monthlyStart = sellerRevenueWindowStart();
    const where = {
      sellerId: seller.id,
      order: { status: OrderStatus.paid, deletedAt: null },
    };
    const [summaryRows, topGroups, monthly] = await Promise.all([
      this.observeDb('seller_revenue.summary', () =>
        this.prisma.$queryRaw<
          Array<{
            totalRevenue: Prisma.Decimal | string | number | null;
            totalSales: bigint | number | string | null;
            orderItemCount: bigint | number | string;
            followerCount: bigint | number | string;
          }>
        >`
          SELECT COALESCE(SUM(oi.total_price), 0) AS totalRevenue,
                 COALESCE(SUM(oi.quantity), 0) AS totalSales,
                 COUNT(*) AS orderItemCount,
                 (SELECT COUNT(*) FROM shop_follows sf WHERE sf.seller_id = ${seller.id}) AS followerCount
          FROM order_items oi
          INNER JOIN orders o ON o.id = oi.order_id
          WHERE oi.seller_id = ${seller.id}
            AND o.status = 'paid'
            AND o.deleted_at IS NULL
        `,
      ),
      this.observeDb('seller_revenue.top_products', () =>
        this.prisma.orderItem.groupBy({
          by: ['productId'],
          where,
          _sum: { totalPrice: true, quantity: true },
          orderBy: [
            { _sum: { totalPrice: 'desc' } },
            { _sum: { quantity: 'desc' } },
            { productId: 'asc' },
          ],
          take: 5,
        }),
      ),
      this.observeDb('seller_revenue.monthly', () =>
        this.prisma.$queryRaw<Array<{ month: string; revenue: string }>>`
          SELECT DATE_FORMAT(COALESCE(o.paid_at, o.created_at), '%Y-%m') AS month,
                 COALESCE(SUM(oi.total_price), 0) AS revenue
          FROM order_items oi
          INNER JOIN orders o ON o.id = oi.order_id
          WHERE oi.seller_id = ${seller.id}
            AND o.status = 'paid'
            AND o.deleted_at IS NULL
            AND (
              o.paid_at >= ${monthlyStart}
              OR (o.paid_at IS NULL AND o.created_at >= ${monthlyStart})
            )
          GROUP BY DATE_FORMAT(COALESCE(o.paid_at, o.created_at), '%Y-%m')
          ORDER BY month ASC
        `,
      ),
    ]);
    const summary = summaryRows[0] ?? {
      totalRevenue: 0,
      totalSales: 0,
      orderItemCount: 0,
      followerCount: 0,
    };
    const topProductIds = topGroups.map((item) => item.productId);
    const [products, snapshots, images] = topProductIds.length
      ? await Promise.all([
          this.observeDb('seller_revenue.product_details', () =>
            this.prisma.product.findMany({
              where: { id: { in: topProductIds } },
              select: {
                id: true,
                title: true,
                slug: true,
                status: true,
                deletedAt: true,
              },
            }),
          ),
          this.observeDb('seller_revenue.product_snapshots', () =>
            this.prisma.orderItem.findMany({
              where: {
                sellerId: seller.id,
                productId: { in: topProductIds },
                order: { status: OrderStatus.paid, deletedAt: null },
              },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              distinct: ['productId'],
              select: { productId: true, productTitle: true, productSlug: true },
            }),
          ),
          this.observeDb('seller_revenue.product_images', () =>
            this.prisma.productImage.findMany({
              where: { productId: { in: topProductIds } },
              orderBy: [
                { productId: 'asc' },
                { isThumbnail: 'desc' },
                { sortOrder: 'asc' },
                { id: 'asc' },
              ],
              select: { productId: true, url: true },
            }),
          ),
        ])
      : [[], [], []];
    const productById = new Map(products.map((product) => [product.id, product]));
    const snapshotById = new Map(snapshots.map((item) => [item.productId, item]));
    const imageByProductId = new Map<string, string>();
    for (const image of images) {
      if (!imageByProductId.has(image.productId)) imageByProductId.set(image.productId, image.url);
    }
    return {
      totalRevenue: Number(summary.totalRevenue ?? 0),
      totalSales: Number(summary.totalSales ?? 0),
      orderItemCount: Number(summary.orderItemCount ?? 0),
      followerCount: Number(summary.followerCount ?? 0),
      monthlyRevenue: monthly.map((item) => ({
        month: item.month,
        revenue: Number(item.revenue),
      })),
      topProducts: topGroups.map((item) => {
        const product = productById.get(item.productId);
        const snapshot = snapshotById.get(item.productId);
        return {
          productId: item.productId,
          // Legacy revenue used the order-item snapshot so historical names
          // remain stable even when the live product is later edited.
          title: snapshot?.productTitle ?? product?.title ?? 'Sản phẩm',
          slug: snapshot?.productSlug ?? product?.slug ?? item.productId,
          sales: Number(item._sum.quantity ?? 0),
          revenue: Number(item._sum.totalPrice ?? 0),
          thumbnail: imageByProductId.get(item.productId) ?? null,
          status: product?.status ?? null,
          isAvailable: Boolean(product && !product.deletedAt),
        };
      }),
    };
  }

  async listReviews(userId: string, role: RoleName) {
    const seller = await this.requireSellerProfile(userId, role);
    const reviews = await this.prisma.review.findMany({
      where: { deletedAt: null, product: { sellerId: seller.id } },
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
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return reviews.map((review) => ({
      ...review,
      product: {
        ...review.product,
        averageRating: Number(review.product.averageRating),
      },
    }));
  }

  async listReviewsPage(userId: string, role: RoleName, query: ReviewQueryDto) {
    const seller = await this.requireSellerProfile(userId, role);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { deletedAt: null, product: { sellerId: seller.id } };
    const [reviews, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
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
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);
    const items = reviews.map((review) => ({
      ...review,
      product: {
        ...review.product,
        averageRating: Number(review.product.averageRating),
      },
    }));
    return this.paginate(items, total, page, limit);
  }

  private async requireSellerProfile(userId: string, role: RoleName) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
    });

    if (!seller) {
      throw new NotFoundException('Bạn chưa tạo hồ sơ người bán.');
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
        currentProductFile: true,
        files: {
          where: { isActive: true, deletedAt: null },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        },
      },
    });

    if (!product) {
      throw new ForbiddenException('Không tìm thấy sản phẩm hoặc sản phẩm không thuộc quyền quản lý của bạn.');
    }

    return product;
  }

  private async findOwnedActiveSource(userId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        deletedAt: null,
        seller: { userId },
      },
      select: {
        currentProductFile: true,
        files: {
          where: { isActive: true, deletedAt: null },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
      },
    });

    if (!product) {
      throw new ForbiddenException('Không tìm thấy sản phẩm hoặc sản phẩm không thuộc quyền quản lý của bạn.');
    }

    return product.currentProductFile ?? product.files[0] ?? null;
  }

  private async findOwnedVersion(userId: string, productId: string, versionId: string) {
    const version = await this.prisma.productFile.findFirst({
      where: {
        id: versionId,
        productId,
        version: { not: null },
        deletedAt: null,
        product: {
          deletedAt: null,
          seller: { userId },
        },
      },
    });
    if (!version) {
      throw new ForbiddenException('Không tìm thấy phiên bản hoặc phiên bản không thuộc quyền quản lý của bạn.');
    }
    return version;
  }

  private assertVersionPublishAllowed(status: ProductStatus) {
    if (status === ProductStatus.admin_hidden) {
      throw new ConflictException(ADMIN_HIDDEN_PRODUCT_MESSAGE);
    }
    if (status === ProductStatus.pending) {
      throw new ConflictException('Không thể tạo phiên bản mới trong khi sản phẩm đang chờ duyệt.');
    }
  }

  private async prepareProductFileStream(file: {
    originalName: string;
    mimeType: string;
    size: number;
    path: string;
    storageDriver: string | null;
    storageKey: string | null;
  }): Promise<{
    stream: Readable;
    fileName: string;
    mimeType: string;
    size: number;
  }> {
    if (file.storageDriver === 'r2' && file.storageKey) {
      const stored = await this.storageService.streamPrivateFile(file.storageKey);
      return {
        stream: stored.stream,
        fileName: file.originalName,
        mimeType: stored.contentType || file.mimeType || 'application/octet-stream',
        size: stored.contentLength ?? file.size,
      };
    }

    const filePath = path.isAbsolute(file.path) ? file.path : path.join(process.cwd(), file.path);
    if (!existsSync(filePath)) {
      throw new NotFoundException('Tệp nguồn không còn trên hệ thống.');
    }
    const stat = statSync(filePath);
    return {
      stream: createReadStream(filePath),
      fileName: file.originalName,
      mimeType: file.mimeType || 'application/octet-stream',
      size: stat.size,
    };
  }

  private assertSellerTransitionAllowed(
    currentStatus: ProductStatus,
    allowedStatuses: ProductStatus[],
    invalidTransitionMessage: string,
  ) {
    if (currentStatus === ProductStatus.admin_hidden) {
      throw new ConflictException(ADMIN_HIDDEN_PRODUCT_MESSAGE);
    }

    if (!allowedStatuses.includes(currentStatus)) {
      throw new ConflictException(invalidTransitionMessage);
    }
  }

  private async transitionOwnedProduct(
    existingProduct: { id: string; sellerId: string; status: ProductStatus },
    allowedStatuses: ProductStatus[],
    nextStatus: ProductStatus,
    invalidTransitionMessage: string,
  ) {
    this.assertSellerTransitionAllowed(existingProduct.status, allowedStatuses, invalidTransitionMessage);

    const transition = await this.prisma.product.updateMany({
      where: {
        id: existingProduct.id,
        sellerId: existingProduct.sellerId,
        deletedAt: null,
        status: { in: allowedStatuses },
      },
      data: { status: nextStatus },
    });

    if (transition.count !== 1) {
      const current = await this.prisma.product.findFirst({
        where: {
          id: existingProduct.id,
          sellerId: existingProduct.sellerId,
          deletedAt: null,
        },
        select: { status: true },
      });

      if (current?.status === ProductStatus.admin_hidden) {
        throw new ConflictException(ADMIN_HIDDEN_PRODUCT_MESSAGE);
      }

      throw new ConflictException(invalidTransitionMessage);
    }

    return this.prisma.product.findUniqueOrThrow({
      where: { id: existingProduct.id },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        currentProductFile: true,
        files: {
          where: { isActive: true, deletedAt: null },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        },
      },
    });
  }

  private async assertProductHasActiveSourceFile(productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { currentProductFileId: true },
    });
    if (!product?.currentProductFileId) {
      throw new BadRequestException('Sản phẩm cần có tệp ZIP nguồn trước khi gửi duyệt.');
    }
  }

  private serializeProduct(product: any) {
    const { files = [], currentProductFile = null, currentProductFileId = null, ...publicProduct } = product;
    const currentFile =
      currentProductFile ??
      files.find((file: any) => file.id === currentProductFileId) ??
      files.find((file: any) => file.isActive) ??
      null;
    return {
      ...publicProduct,
      price: Number(product.price),
      averageRating: Number(product.averageRating),
      images: product.images ?? [],
      currentVersion: currentFile?.version ?? null,
      files: currentFile ? [this.serializeProductFile(currentFile, currentFile.id)] : [],
    };
  }

  private serializeProductFile(file: any, currentProductFileId?: string | null) {
    return {
      id: file.id,
      originalName: file.originalName,
      fileExt: file.fileExt,
      mimeType: file.mimeType,
      size: file.size,
      version: file.version,
      changelog: file.changelog,
      isActive: file.isActive,
      isCurrent: currentProductFileId === undefined ? file.isActive : file.id === currentProductFileId,
      publishedAt: file.publishedAt,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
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
    if (existing) throw new ConflictException('Tên shop đã được sử dụng.');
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

  private maxUploadBytes(envKey: string, fallbackMb: number) {
    const mb = Number(this.configService.get<string>(envKey) ?? fallbackMb);
    return mb * 1024 * 1024;
  }

  private maxProductImages() {
    const value = Number(this.configService.get<string>('MAX_PRODUCT_IMAGES') ?? 11);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 11;
  }

  private validateProductPrice(price: unknown) {
    const value = Number(price);
    const minPrice = this.productPriceLimit('MIN_PRODUCT_PRICE', DEFAULT_MIN_PRODUCT_PRICE);
    const maxPrice = this.productPriceLimit('MAX_PRODUCT_PRICE', DEFAULT_MAX_PRODUCT_PRICE);

    if (!Number.isFinite(value) || value < minPrice || value > maxPrice) {
      throw new BadRequestException(`Giá sản phẩm phải từ ${formatVnd(minPrice)} đến ${formatVnd(maxPrice)}.`);
    }
  }

  private productPriceLimit(envKey: string, fallback: number) {
    const value = Number(this.configService.get<string>(envKey) ?? fallback);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  private validateProductAssets(
    files: ProductAssetFiles,
    options: { requireSourceFile: boolean; existingImageCount: number },
  ) {
    const sourceFile = files.sourceFile;
    const demoImages = files.demoImages ?? [];
    const maxSourceMb = Number(this.configService.get<string>('MAX_SOURCE_FILE_SIZE_MB') ?? 50);
    const maxImageMb = Number(this.configService.get<string>('MAX_IMAGE_SIZE_MB') ?? 2);
    const maxSourceBytes = this.maxUploadBytes('MAX_SOURCE_FILE_SIZE_MB', 50);
    const maxImageBytes = this.maxUploadBytes('MAX_IMAGE_SIZE_MB', 2);

    if (options.requireSourceFile && !sourceFile) {
      throw new BadRequestException('Vui lòng chọn tệp ZIP nguồn sản phẩm trước khi lưu.');
    }

    if (sourceFile) {
      const sourceName = String(sourceFile.originalname ?? '').toLowerCase();
      if (!sourceName.endsWith('.zip') && !sourceName.endsWith('.rar')) {
        throw new BadRequestException('Vui lòng chọn tệp .zip hoặc .rar hợp lệ cho mã nguồn sản phẩm.');
      }
      if (
        ![
          'application/zip',
          'application/x-zip-compressed',
          'application/vnd.rar',
          'application/x-rar-compressed',
          'application/octet-stream',
        ].includes(sourceFile.mimetype)
      ) {
        throw new BadRequestException('Vui lòng chọn tệp .zip hoặc .rar hợp lệ cho mã nguồn sản phẩm.');
      }
      if (sourceFile.size > maxSourceBytes) {
        throw new BadRequestException(
          `Tệp sản phẩm vượt quá dung lượng cho phép. Vui lòng chọn tệp ZIP không quá ${maxSourceMb} MB.`,
        );
      }
    }

    const maxProductImages = this.maxProductImages();
    if (options.existingImageCount + demoImages.length > maxProductImages) {
      throw new BadRequestException(`Tối đa ${maxProductImages} ảnh cho mỗi sản phẩm.`);
    }

    for (const image of demoImages) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.mimetype)) {
        throw new BadRequestException('Ảnh demo chỉ hỗ trợ JPG, PNG hoặc WEBP.');
      }
      if (image.size > maxImageBytes) {
        throw new BadRequestException(`Ảnh demo vượt quá dung lượng cho phép ${maxImageMb} MB.`);
      }
    }
  }

  private async uploadProductImages(
    files: any[],
    keyPrefix: string,
    uploadedObjects: Array<{ bucket: string; key: string }>,
  ) {
    const uploaded: StorageObject[] = [];
    for (const file of files) {
      const stored = await this.storageService.uploadPublicImage(file, {
        keyPrefix,
        allowedExts: ['.jpg', '.jpeg', '.png', '.webp'],
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        maxSizeBytes: this.maxUploadBytes('MAX_IMAGE_SIZE_MB', 2),
      });
      uploadedObjects.push({ bucket: stored.bucket, key: stored.key });
      uploaded.push(stored);
    }
    return uploaded;
  }

  private async uploadProductSourceFile(
    file: any,
    keyPrefix: string,
    uploadedObjects: Array<{ bucket: string; key: string }>,
  ) {
    if (!file) throw new BadRequestException('Vui lòng chọn tệp ZIP nguồn sản phẩm trước khi lưu.');
    const stored = await this.storageService.uploadPrivateFile(file, {
      keyPrefix,
      allowedExts: ['.zip', '.rar'],
      allowedMimeTypes: [
        'application/zip',
        'application/x-zip-compressed',
        'application/vnd.rar',
        'application/x-rar-compressed',
        'application/octet-stream',
      ],
      maxSizeBytes: this.maxUploadBytes('MAX_SOURCE_FILE_SIZE_MB', 50),
    });
    uploadedObjects.push({ bucket: stored.bucket, key: stored.key });
    return stored;
  }

  private async verifyDirectProductSource(sellerId: string, uploadId: string, context: string) {
    return this.storageService.verifyPrivateUpload({
      keyPrefix: `products/source-uploads/${sellerId}`,
      uploadId,
      context,
      allowedExts: PRODUCT_SOURCE_EXTENSIONS,
      allowedMimeTypes: PRODUCT_SOURCE_MIME_TYPES,
      maxSizeBytes: this.maxUploadBytes('MAX_SOURCE_FILE_SIZE_MB', 50),
    });
  }

  private async persistProductVersion(
    sellerId: string,
    productId: string,
    dto: CreateProductVersionDto,
    stored: StorageObject,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockProductAssets(tx, productId);
      const current = await tx.product.findFirst({
        where: {
          id: productId,
          sellerId,
          deletedAt: null,
        },
        select: {
          status: true,
          currentProductFileId: true,
          currentProductFile: { select: { version: true } },
        },
      });
      if (!current) {
        throw new ForbiddenException('Không tìm thấy sản phẩm hoặc sản phẩm không thuộc quyền quản lý của bạn.');
      }

      const replay = await tx.productFile.findFirst({
        where: { storageKey: stored.key, deletedAt: null },
      });
      if (replay) {
        if (replay.productId === productId && replay.version === dto.version) {
          return replay;
        }
        throw new ConflictException('Tệp tải lên này đã được sử dụng cho một phiên bản khác.');
      }

      this.assertVersionPublishAllowed(current.status);
      const currentVersion = current.currentProductFile?.version;
      if (currentVersion && compareProductVersions(dto.version, currentVersion) <= 0) {
        throw new ConflictException(`Phiên bản mới phải lớn hơn phiên bản hiện tại ${currentVersion}.`);
      }

      await tx.productFile.updateMany({
        where: { productId, isActive: true },
        data: { isActive: false },
      });
      const version = await tx.productFile.create({
        data: {
          productId,
          originalName: stored.originalName,
          fileName: stored.key.split('/').pop() ?? stored.key,
          fileExt: stored.ext,
          mimeType: stored.mimeType,
          size: stored.size,
          path: stored.key,
          storageDriver: stored.driver,
          bucket: stored.bucket,
          storageKey: stored.key,
          version: dto.version,
          changelog: dto.changelog,
          isActive: true,
          publishedAt: null,
        },
      });
      await tx.product.update({
        where: { id: productId },
        data: {
          currentProductFileId: version.id,
          ...(current.status === ProductStatus.approved ? { status: ProductStatus.pending } : {}),
        },
      });
      return version;
    });
  }

  private async cleanupUploadedObjects(objects: Array<{ bucket: string; key: string }>) {
    await Promise.all(
      objects.map((object) => this.cleanupStorageObject(object, 'uploaded_object', undefined, 'db_persistence_failed')),
    );
  }

  private async cleanupStorageObject(
    object: { bucket: string; key: string },
    entityType: string,
    entityId: string | undefined,
    reason: string,
  ) {
    if (this.storageCleanupService) {
      return this.storageCleanupService.safeDeleteObject({
        bucket: object.bucket,
        key: object.key,
        entityType,
        entityId,
        reason,
      });
    }

    try {
      await this.storageService.deleteObject(object.bucket, object.key);
      return true;
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'r2_cleanup_failed',
          bucket: object.bucket,
          key: object.key,
          entityType,
          entityId: entityId ?? null,
          reason,
          attempt: 1,
          error: error instanceof Error ? error.message : 'unknown error',
        }),
      );
      return false;
    }
  }

  private async lockProductAssets(tx: Prisma.TransactionClient, productId: string) {
    await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId} FOR UPDATE`;
  }

  private logProductSourceTiming(input: {
    event: string;
    requestTiming: UploadRequestTiming;
    serviceStartedAt: number;
    sourceStartedAt: number;
    sourceCompletedAt: number;
    transactionStartedAt: number;
    transactionCompletedAt: number;
    completedAt: number;
    transport: 'backend_proxy' | 'direct_r2';
    sizeBytes: number;
  }) {
    const serviceMs = input.completedAt - input.serviceStartedAt;
    const totalRequestMs = input.requestTiming.requestStartedAtNs
      ? Number(process.hrtime.bigint() - input.requestTiming.requestStartedAtNs) / 1_000_000
      : null;
    this.logger.debug(
      JSON.stringify({
        event: input.event,
        requestId: input.requestTiming.requestId ?? null,
        transport: input.transport,
        sizeBytes: input.sizeBytes,
        requestReceiveToFileReadyMs:
          totalRequestMs === null ? null : Math.max(0, Math.round(totalRequestMs - serviceMs)),
        validationMs: Math.round(input.sourceStartedAt - input.serviceStartedAt),
        r2UploadMs:
          input.transport === 'backend_proxy' ? Math.round(input.sourceCompletedAt - input.sourceStartedAt) : null,
        r2VerifyMs:
          input.transport === 'direct_r2' ? Math.round(input.sourceCompletedAt - input.sourceStartedAt) : null,
        dbTransactionMs: Math.round(input.transactionCompletedAt - input.transactionStartedAt),
        totalRequestToServiceCompleteMs: totalRequestMs === null ? null : Math.round(totalRequestMs),
      }),
    );
  }

  private observeDb<T>(operation: string, callback: () => Promise<T>) {
    return this.databaseObservability
      ? this.databaseObservability.measureOperation(operation, callback)
      : callback();
  }

  private paginate(items: unknown[], total: number, page: number, limit: number) {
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

  private normalizeTechnologies(value: unknown) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
      }
    }
    return [];
  }
}
