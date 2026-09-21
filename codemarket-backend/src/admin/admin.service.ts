import { randomUUID } from "node:crypto";
import { createReadStream, existsSync, statSync } from "node:fs";
import * as path from "node:path";
import type { Readable } from "node:stream";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ConversationReportStatus,
  DisputeStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PayoutRequestStatus,
  Prisma,
  ProductStatus,
  ReviewStatus,
  RoleName,
  SellerStatus,
  SellerTransactionType,
  SellerTransactionStatus,
  UserNotificationType,
  UserStatus,
  MessengerConversationStatus,
} from "@prisma/client";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { MailService } from "../auth/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import { CouponsService } from "../coupons/coupons.service";
import { AdminQueryDto } from "./dto/admin-query.dto";
import { AdminProductQueryDto } from "./dto/admin-product-query.dto";
import { AdminReviewQueryDto } from "./dto/admin-review-query.dto";
import { AdminSellerQueryDto } from "./dto/admin-seller-query.dto";
import { AdminUserQueryDto } from "./dto/admin-user-query.dto";
import {
  AdminChatReportDetailQueryDto,
  AdminChatReportQueryDto,
} from "./dto/admin-chat-report-query.dto";
import { AuditLogQueryDto } from "./dto/audit-log-query.dto";
import { CreateCategoryDto, UpdateCategoryDto } from "./dto/category.dto";
import { LockChatConversationDto } from "./dto/lock-chat-conversation.dto";
import { ManualApproveOrderDto } from "./dto/manual-approve-order.dto";
import { OrderQueryDto } from "./dto/order-query.dto";
import { RejectProductDto } from "./dto/reject-product.dto";
import { UpdateChatReportStatusDto } from "./dto/update-chat-report-status.dto";
import { UpdateUserRoleDto } from "./dto/update-user-role.dto";
import { UpdateUserStatusDto } from "./dto/update-user-status.dto";
import { UpdateSellerStatusDto } from "./dto/update-seller-status.dto";
import { UserNotificationService } from "../notifications/user-notification.service";
import { SellerRankingService } from "../sellers/seller-ranking.service";
import { StorageService } from "../storage/storage.service";
import type { RealtimeNotification } from "../notifications/user-notification-realtime.service";
import { ShopActivityEventService } from "../notifications/shop-activity-event.service";
import {
  ACTIONABLE_CHAT_REPORT_STATUSES,
  ACTIONABLE_DISPUTE_STATUSES,
  ACTIONABLE_PRODUCT_REPORT_STATUSES,
  ACTIONABLE_REFUND_STATUSES,
  ACTIONABLE_SELLER_STATUSES,
} from "./admin-action-counts.constants";
import {
  AdminProductFileQueryDto,
  AdminProductFileState,
} from "./dto/admin-product-file-query.dto";
import { ProductVersionHistoryQueryDto } from "../common/dto/product-version-history-query.dto";
import {
  decodeProductVersionHistoryCursor,
  productVersionHistoryCursorPage,
  productVersionHistoryCursorWhere,
} from "../common/pagination/product-version-history-cursor";
import { ShortTtlSingleFlightCache } from "../common/cache/short-ttl-single-flight.cache";
import { DatabaseObservabilityService } from "../common/database/database-observability.service";

type AdminActionCountsResult = {
  sellersPending: number;
  refundsActionable: number;
  sellerTransactionsActionable: number;
  disputes: number;
  payouts: {
    reconciliation: number;
    pendingReview: number;
    approvedAwaitingPayment: number;
    totalActionable: number;
  };
  productReports: number;
  chatReports: number;
  pendingProducts: number;
  messengerConversationsActionable: number;
  total: number;
};

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);
  private readonly actionCountsCache: ShortTtlSingleFlightCache<AdminActionCountsResult>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly couponsService: CouponsService,
    @Optional()
    private readonly userNotificationService?: UserNotificationService,
    @Optional()
    private readonly sellerRankingService?: SellerRankingService,
    @Optional()
    private readonly storageService?: StorageService,
    @Optional()
    private readonly shopActivityEvents?: ShopActivityEventService,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly databaseObservability?: DatabaseObservabilityService,
  ) {
    this.actionCountsCache = new ShortTtlSingleFlightCache(
      this.adminActionCountsCacheTtlMs(),
    );
  }

  async users(query: AdminUserQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.role ? { role: { name: query.role } } : {}),
      ...(query.q
        ? {
            OR: [
              { email: { contains: query.q } },
              { username: { contains: query.q } },
              { fullName: { contains: query.q } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          status: true,
          createdAt: true,
          role: { select: { id: true, name: true } },
          sellerProfile: { select: { id: true, shopName: true, status: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return this.paginate(items, total, page, limit);
  }

  async user(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        avatarUrl: true,
        phone: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        role: { select: { id: true, name: true } },
        sellerProfile: true,
        _count: { select: { orders: true, reviews: true, downloads: true } },
      },
    });
    if (!user) throw new NotFoundException("Không tìm thấy người dùng.");
    return user;
  }

  async updateUserStatus(
    actorId: string,
    id: string,
    dto: UpdateUserStatusDto,
  ) {
    if (actorId === id && dto.status === UserStatus.blocked) {
      throw new BadRequestException(
        "Bạn không thể tự khóa tài khoản của mình.",
      );
    }

    const statusChangedAt = new Date();
    const user = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { status: dto.status },
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          status: true,
          createdAt: true,
          role: { select: { id: true, name: true } },
          sellerProfile: {
            select: { id: true, shopName: true, status: true },
          },
        },
      });
      if (
        dto.status === UserStatus.active &&
        updated.sellerProfile?.status === SellerStatus.approved
      ) {
        await this.shopActivityEvents?.captureSellerProductsFirstPublic(
          tx,
          updated.sellerProfile.id,
          statusChangedAt,
        );
      }
      return updated;
    });

    if (dto.status === UserStatus.blocked) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    this.sellerRankingService?.invalidateCache();
    await this.audit(actorId, "admin.user.status", "user", id, dto);
    return user;
  }

  async updateUserRole(actorId: string, id: string, dto: UpdateUserRoleDto) {
    const role = await this.prisma.role.findUnique({
      where: { name: dto.role },
    });
    if (!role) throw new NotFoundException("Không tìm thấy vai trò.");
    const user = await this.prisma.user.update({
      where: { id },
      data: { roleId: role.id },
    });
    await this.audit(actorId, "admin.user.role", "user", id, dto);
    return user;
  }

  async sellers(query: AdminSellerQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { shopName: { contains: query.q } },
              { slug: { contains: query.q } },
              { user: { email: { contains: query.q } } },
              { user: { username: { contains: query.q } } },
              { user: { fullName: { contains: query.q } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.sellerProfile.findMany({
        where,
        include: this.sellerInclude(),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.sellerProfile.count({ where }),
    ]);

    return this.paginate(items, total, page, limit);
  }

  async seller(id: string) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: { id, deletedAt: null },
      include: this.sellerInclude(),
    });
    if (!seller) throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
    return seller;
  }

  async updateSellerStatus(
    actorId: string,
    id: string,
    dto: UpdateSellerStatusDto,
  ) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true, status: true },
    });
    if (!seller) throw new NotFoundException("Không tìm thấy hồ sơ người bán.");

    const allowedTransitions: Record<SellerStatus, SellerStatus[]> = {
      [SellerStatus.pending]: [SellerStatus.approved, SellerStatus.rejected],
      [SellerStatus.approved]: [SellerStatus.suspended],
      [SellerStatus.rejected]: [SellerStatus.pending, SellerStatus.approved],
      [SellerStatus.suspended]: [SellerStatus.approved],
    };
    if (!allowedTransitions[seller.status].includes(dto.status)) {
      throw new ConflictException(
        `Không thể chuyển trạng thái người bán từ ${seller.status} sang ${dto.status}.`,
      );
    }

    const action = this.sellerStatusAuditAction(seller.status, dto.status);
    const realtimeNotifications = await this.prisma.$transaction(async (tx) => {
      const transition = await tx.sellerProfile.updateMany({
        where: { id, deletedAt: null, status: seller.status },
        data: { status: dto.status },
      });
      if (transition.count !== 1) {
        throw new ConflictException(
          "Trạng thái người bán đã thay đổi. Vui lòng tải lại và thử lại.",
        );
      }

      if (dto.status === SellerStatus.approved) {
        await this.shopActivityEvents?.captureSellerProductsFirstPublic(
          tx,
          id,
          new Date(),
        );
      }

      await tx.auditLog.create({
        data: {
          actorId,
          action,
          entityType: "seller_profile",
          entityId: id,
          metadata: {
            sellerProfileId: id,
            userId: seller.userId,
            previousStatus: seller.status,
            newStatus: dto.status,
            adminId: actorId,
          },
        },
      });
      return (
        (await this.userNotificationService?.notifySellerStatus(
          id,
          dto.status === SellerStatus.approved
            ? UserNotificationType.SELLER_APPROVED
            : dto.status === SellerStatus.rejected
              ? UserNotificationType.SELLER_REJECTED
              : UserNotificationType.SELLER_SUSPENDED,
          tx,
          seller.status,
        )) ?? []
      );
    });
    this.userNotificationService?.emitRealtime(realtimeNotifications);
    this.sellerRankingService?.invalidateCache();

    return this.seller(id);
  }

  async products(query: AdminProductQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q } },
              { slug: { contains: query.q } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          seller: { select: { id: true, shopName: true, slug: true } },
          currentProductFile: {
            select: {
              id: true,
              version: true,
              changelog: true,
              originalName: true,
              fileExt: true,
              size: true,
              publishedAt: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    return this.paginate(
      items.map((item) => this.product(item)),
      total,
      page,
      limit,
    );
  }

  async productFiles(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        deletedAt: true,
        createdAt: true,
        updatedAt: true,
        currentProductFileId: true,
        category: { select: { id: true, name: true, slug: true } },
        seller: { select: { id: true, shopName: true, slug: true } },
        files: {
          where: { version: { not: null }, deletedAt: null },
          select: {
            id: true,
            productId: true,
            originalName: true,
            fileExt: true,
            mimeType: true,
            size: true,
            version: true,
            changelog: true,
            isActive: true,
            publishedAt: true,
            createdAt: true,
          },
          orderBy: [
            { publishedAt: "desc" },
            { createdAt: "desc" },
            { id: "desc" },
          ],
        },
      },
    });
    if (!product) {
      throw new NotFoundException("Không tìm thấy sản phẩm.");
    }

    const versions = product.files.map((file) =>
      this.serializeAdminProductFile(file, product.currentProductFileId),
    );
    return {
      product: {
        id: product.id,
        title: product.title,
        slug: product.slug,
        status: product.status,
        deletedAt: product.deletedAt,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
        category: product.category,
        seller: product.seller,
      },
      currentSource: versions.find((version) => version.isCurrent) ?? null,
      versions,
    };
  }

  async productFileSummary(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        deletedAt: true,
        createdAt: true,
        updatedAt: true,
        category: { select: { id: true, name: true, slug: true } },
        seller: { select: { id: true, shopName: true, slug: true } },
        currentProductFile: {
          select: {
            id: true,
            productId: true,
            originalName: true,
            fileExt: true,
            mimeType: true,
            size: true,
            version: true,
            changelog: true,
            isActive: true,
            publishedAt: true,
            createdAt: true,
          },
        },
      },
    });
    if (!product) {
      throw new NotFoundException("Không tìm thấy sản phẩm.");
    }

    return {
      product: {
        id: product.id,
        title: product.title,
        slug: product.slug,
        status: product.status,
        deletedAt: product.deletedAt,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
        category: product.category,
        seller: product.seller,
      },
      currentSource: product.currentProductFile
        ? this.serializeAdminProductFile(
            product.currentProductFile,
            product.currentProductFile.id,
          )
        : null,
    };
  }

  async productVersionHistory(
    productId: string,
    query: ProductVersionHistoryQueryDto,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { currentProductFileId: true },
    });
    if (!product) {
      throw new NotFoundException("Không tìm thấy sản phẩm.");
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
        productId: true,
        originalName: true,
        fileExt: true,
        mimeType: true,
        size: true,
        version: true,
        changelog: true,
        isActive: true,
        publishedAt: true,
        createdAt: true,
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const page = productVersionHistoryCursorPage(productId, rows, limit);

    return {
      ...page,
      items: page.items.map((file) =>
        this.serializeAdminProductFile(file, product.currentProductFileId),
      ),
    };
  }

  async productFileInventory(query: AdminProductFileQueryDto) {
    const { page, limit, skip } = this.page(query);
    if (
      query.minSize !== undefined &&
      query.maxSize !== undefined &&
      query.minSize > query.maxSize
    ) {
      throw new BadRequestException(
        "Dung lượng tối thiểu không được lớn hơn dung lượng tối đa.",
      );
    }
    if (
      query.fromDate &&
      query.toDate &&
      new Date(query.fromDate) > new Date(query.toDate)
    ) {
      throw new BadRequestException(
        "Ngày bắt đầu không được sau ngày kết thúc.",
      );
    }

    const where: Prisma.ProductFileWhereInput = {
      version: { not: null },
      deletedAt: null,
      ...(query.q
        ? {
            OR: [
              { originalName: { contains: query.q } },
              { product: { title: { contains: query.q } } },
            ],
          }
        : {}),
      AND: [
        ...(query.seller
          ? [
              {
                product: {
                  seller: {
                    OR: [
                      { id: query.seller },
                      { shopName: { contains: query.seller } },
                      { slug: { contains: query.seller } },
                    ],
                  },
                },
              },
            ]
          : []),
        ...(query.productStatus
          ? [{ product: { status: query.productStatus } }]
          : []),
      ],
      ...(query.fileType ? { fileExt: `.${query.fileType}` } : {}),
      ...(query.state === AdminProductFileState.CURRENT
        ? { currentForProduct: { isNot: null } }
        : query.state === AdminProductFileState.HISTORICAL
          ? { currentForProduct: { is: null } }
          : {}),
      ...(query.fromDate || query.toDate
        ? {
            createdAt: {
              ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
              ...(query.toDate ? { lte: this.endOfDay(query.toDate) } : {}),
            },
          }
        : {}),
      ...(query.minSize !== undefined || query.maxSize !== undefined
        ? {
            size: {
              ...(query.minSize !== undefined ? { gte: query.minSize } : {}),
              ...(query.maxSize !== undefined ? { lte: query.maxSize } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.productFile.findMany({
        where,
        select: {
          id: true,
          productId: true,
          originalName: true,
          fileExt: true,
          mimeType: true,
          size: true,
          version: true,
          changelog: true,
          isActive: true,
          publishedAt: true,
          createdAt: true,
          currentForProduct: { select: { id: true } },
          product: {
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              deletedAt: true,
              seller: { select: { id: true, shopName: true, slug: true } },
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.productFile.count({ where }),
    ]);

    return this.paginate(
      items.map(({ currentForProduct, ...file }) => ({
        ...this.serializeAdminProductFile(
          file,
          currentForProduct ? file.id : null,
        ),
        product: file.product,
      })),
      total,
      page,
      limit,
    );
  }

  async prepareProductFileDownload(
    productId: string,
    productFileId: string,
  ): Promise<{
    stream: Readable;
    fileName: string;
    mimeType: string;
    size: number;
  }> {
    const file = await this.prisma.productFile.findFirst({
      where: {
        id: productFileId,
        productId,
        version: { not: null },
        deletedAt: null,
      },
      select: {
        originalName: true,
        mimeType: true,
        size: true,
        path: true,
        storageDriver: true,
        storageKey: true,
      },
    });
    if (!file) {
      throw new NotFoundException("Không tìm thấy phiên bản tệp sản phẩm.");
    }

    if (file.storageDriver === "r2" && file.storageKey) {
      if (!this.storageService) {
        throw new NotFoundException("Kho lưu trữ tệp chưa sẵn sàng.");
      }
      try {
        const stored = await this.storageService.streamPrivateFile(
          file.storageKey,
        );
        return {
          stream: stored.stream,
          fileName: file.originalName,
          mimeType:
            stored.contentType || file.mimeType || "application/octet-stream",
          size: stored.contentLength ?? file.size,
        };
      } catch (error) {
        const errorCode = this.storageErrorCode(error);
        this.logger.warn(
          JSON.stringify({
            event: "admin_product_file_download_storage_failed",
            productId,
            productFileId,
            storageDriver: "r2",
            errorCode,
          }),
        );
        if (this.isMissingStorageObject(error)) {
          throw new NotFoundException(
            "Tệp sản phẩm không còn trên hệ thống lưu trữ.",
          );
        }
        throw error;
      }
    }

    const filePath = path.isAbsolute(file.path)
      ? file.path
      : path.join(process.cwd(), file.path);
    if (!existsSync(filePath)) {
      this.logger.warn(
        JSON.stringify({
          event: "admin_product_file_download_storage_failed",
          productId,
          productFileId,
          storageDriver: "local",
          errorCode: "FILE_NOT_FOUND",
        }),
      );
      throw new NotFoundException("Tệp sản phẩm không còn trên hệ thống.");
    }
    const stat = statSync(filePath);
    return {
      stream: createReadStream(filePath),
      fileName: file.originalName,
      mimeType: file.mimeType || "application/octet-stream",
      size: stat.size,
    };
  }

  async approveProduct(actorId: string, id: string) {
    const current = await this.prisma.product.findUnique({
      where: { id },
      select: {
        status: true,
        currentProductFile: {
          select: { id: true, version: true, deletedAt: true },
        },
      },
    });
    if (!current) throw new NotFoundException("Không tìm thấy sản phẩm.");
    if (
      !current.currentProductFile ||
      current.currentProductFile.deletedAt ||
      !current.currentProductFile.version
    ) {
      throw new BadRequestException(
        "Sản phẩm cần có phiên bản nguồn hợp lệ trước khi duyệt.",
      );
    }

    const approvedAt = new Date();
    const currentProductFileId = current.currentProductFile.id;
    const product = await this.prisma.$transaction(async (tx) => {
      await tx.productFile.updateMany({
        where: {
          id: currentProductFileId,
          publishedAt: null,
        },
        data: { publishedAt: approvedAt },
      });
      await tx.product.update({
        where: { id },
        data: {
          status: ProductStatus.approved,
          rejectReason: null,
          approvedAt,
        },
      });
      await tx.product.updateMany({
        where: { id, publishedAt: null },
        data: { publishedAt: approvedAt },
      });
      await this.shopActivityEvents?.captureProductFirstPublic(
        tx,
        id,
        approvedAt,
      );
      return tx.product.findUniqueOrThrow({ where: { id } });
    });
    this.sellerRankingService?.invalidateCache();
    await this.audit(actorId, "admin.product.approve", "product", id);
    if (current.status !== ProductStatus.approved) {
      await this.userNotificationService?.notifyProductTransition(
        id,
        UserNotificationType.PRODUCT_APPROVED,
      );
    }
    return this.product(product);
  }

  async rejectProduct(actorId: string, id: string, dto: RejectProductDto) {
    const current = await this.prisma.product.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current) throw new NotFoundException("Không tìm thấy sản phẩm.");
    const product = await this.prisma.product.update({
      where: { id },
      data: {
        status: ProductStatus.rejected,
        rejectReason: dto.reason ?? "Bị quản trị viên từ chối.",
      },
    });
    this.sellerRankingService?.invalidateCache();
    await this.audit(actorId, "admin.product.reject", "product", id, dto);
    if (current.status !== ProductStatus.rejected) {
      await this.userNotificationService?.notifyProductTransition(
        id,
        UserNotificationType.PRODUCT_REJECTED,
      );
    }
    return this.product(product);
  }

  async hideProduct(actorId: string, id: string) {
    const current = await this.prisma.product.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current) throw new NotFoundException("Không tìm thấy sản phẩm.");
    const product = await this.prisma.product.update({
      where: { id },
      data: { status: ProductStatus.admin_hidden },
    });
    this.sellerRankingService?.invalidateCache();
    await this.audit(actorId, "admin.product.hide", "product", id);
    if (current.status !== ProductStatus.admin_hidden) {
      await this.userNotificationService?.notifyProductTransition(
        id,
        UserNotificationType.PRODUCT_ADMIN_HIDDEN,
      );
    }
    return this.product(product);
  }

  async showProduct(actorId: string, id: string) {
    const occurredAt = new Date();
    const transition = await this.prisma.$transaction(async (tx) => {
      const result = await tx.product.updateMany({
        where: {
          id,
          deletedAt: null,
          status: { in: [ProductStatus.hidden, ProductStatus.admin_hidden] },
        },
        data: { status: ProductStatus.approved },
      });
      if (result.count === 1) {
        await this.shopActivityEvents?.captureProductFirstPublic(
          tx,
          id,
          occurredAt,
        );
      }
      return result;
    });

    if (transition.count !== 1) {
      throw new ConflictException(
        "Sản phẩm không ở trạng thái có thể khôi phục.",
      );
    }

    const product = await this.prisma.product.findUniqueOrThrow({
      where: { id },
    });
    this.sellerRankingService?.invalidateCache();
    await this.audit(actorId, "admin.product.show", "product", id);
    return this.product(product);
  }

  async deleteProduct(actorId: string, id: string) {
    await this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    this.sellerRankingService?.invalidateCache();
    await this.audit(actorId, "admin.product.delete", "product", id);
    return { message: "Đã xóa sản phẩm" };
  }

  async categories(query: AdminQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = {
      deletedAt: null,
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q } },
              { slug: { contains: query.q } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.category.count({ where }),
    ]);
    return this.paginate(items, total, page, limit);
  }

  async createCategory(actorId: string, dto: CreateCategoryDto) {
    const category = await this.prisma.category.create({
      data: {
        ...dto,
        slug: await this.uniqueCategorySlug(dto.name),
        isActive: dto.isActive ?? true,
      },
    });
    await this.audit(
      actorId,
      "admin.category.create",
      "category",
      category.id,
      dto,
    );
    return category;
  }

  async updateCategory(actorId: string, id: string, dto: UpdateCategoryDto) {
    const category = await this.prisma.category.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.name
          ? { slug: await this.uniqueCategorySlug(dto.name, id) }
          : {}),
      },
    });
    await this.audit(actorId, "admin.category.update", "category", id, dto);
    return category;
  }

  async deleteCategory(actorId: string, id: string) {
    await this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await this.audit(actorId, "admin.category.delete", "category", id);
    return { message: "Đã xóa danh mục" };
  }

  async orders(query: OrderQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { orderNumber: { contains: query.q } },
              { user: { email: { contains: query.q } } },
              { user: { fullName: { contains: query.q } } },
              { items: { some: { productTitle: { contains: query.q } } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, fullName: true } },
          items: true,
          payments: {
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 5,
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);
    return this.paginate(
      items.map((item) => this.serializeOrderBase(item)),
      total,
      page,
      limit,
    );
  }

  async order(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        items: {
          include: { seller: { select: { id: true, shopName: true } } },
        },
        payments: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
        },
      },
    });
    if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
    return this.orderSerialize(order);
  }

  async manualApproveOrder(
    actorId: string,
    id: string,
    dto: ManualApproveOrderDto,
  ) {
    await this.couponsService.expireReservations();
    const existingOrder = await this.prisma.order.findUnique({
      where: { id },
      select: { id: true, status: true, deletedAt: true },
    });
    if (!existingOrder || existingOrder.deletedAt) {
      throw new NotFoundException("Không tìm thấy đơn hàng.");
    }
    if (existingOrder.status === OrderStatus.paid) {
      throw new BadRequestException("Đơn hàng này đã được thanh toán.");
    }
    if (existingOrder.status !== OrderStatus.pending) {
      throw new BadRequestException(
        "Chỉ có thể duyệt thủ công đơn hàng đang chờ thanh toán.",
      );
    }

    const approvedAt = new Date();
    const transactionId = `MANUAL-${Date.now()}`;
    const note = dto.note?.trim() || undefined;
    const orderSnapshot = await this.prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        payments: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
        },
      },
    });

    if (!orderSnapshot || orderSnapshot.deletedAt) {
      throw new NotFoundException("Không tìm thấy đơn hàng.");
    }
    if (!orderSnapshot.items.length) {
      throw new BadRequestException(
        "Dữ liệu đơn hàng chưa đầy đủ nên chưa thể duyệt thủ công.",
      );
    }

    const orderItemIds = orderSnapshot.items.map((item) => item.id);
    const [openDisputes, existingSaleTransactions] = await Promise.all([
      this.prisma.dispute.findMany({
        where: {
          orderItemId: { in: orderItemIds },
          status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
        },
        select: { orderItemId: true },
      }),
      this.prisma.sellerTransaction.findMany({
        where: {
          orderItemId: { in: orderItemIds },
          type: SellerTransactionType.sale,
        },
        select: { orderItemId: true, sellerId: true },
      }),
    ]);
    const openDisputeItemIds = new Set(
      openDisputes.map((dispute) => dispute.orderItemId),
    );
    const existingSaleKeys = new Set(
      existingSaleTransactions.map(
        (transaction) => `${transaction.orderItemId}:${transaction.sellerId}`,
      ),
    );

    let orderId: string;
    let realtimeNotifications: RealtimeNotification[] = [];
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
        const currentOrder = await tx.order.findUnique({
          where: { id },
          include: {
            items: {
              include: { seller: { select: { userId: true } } },
            },
            payments: {
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 20,
            },
          },
        });
        if (!currentOrder || currentOrder.deletedAt) {
          throw new NotFoundException("Không tìm thấy đơn hàng.");
        }

        const guardedUpdate = await tx.order.updateMany({
          where: { id, status: OrderStatus.pending, deletedAt: null },
          data: { status: OrderStatus.paid, paidAt: approvedAt },
        });
        if (guardedUpdate.count === 0) {
          throw new BadRequestException(
            "Đơn hàng đã được xử lý hoặc không còn ở trạng thái chờ thanh toán.",
          );
        }

        await this.couponsService.consumeOrderRedemptions(tx, currentOrder.id);

        const latestPayment = currentOrder.payments[0];
        const payment = latestPayment
          ? await tx.payment.update({
              where: { id: latestPayment.id },
              data: {
                status: PaymentStatus.success,
                paidAt: approvedAt,
                transactionId: latestPayment.transactionId ?? transactionId,
                provider: latestPayment.provider ?? "manual_admin",
                failedReason: null,
                providerData: {
                  manualApproved: true,
                  approvedByAdminId: actorId,
                  approvedAt: approvedAt.toISOString(),
                  note: note ?? null,
                  previousProviderData: latestPayment.providerData,
                } as any,
              },
            })
          : await tx.payment.create({
              data: {
                orderId: currentOrder.id,
                userId: currentOrder.userId,
                amount: currentOrder.total,
                method: PaymentMethod.mock,
                provider: "manual_admin",
                status: PaymentStatus.success,
                transactionId,
                paidAt: approvedAt,
                providerData: {
                  manualApproved: true,
                  approvedByAdminId: actorId,
                  approvedAt: approvedAt.toISOString(),
                  note: note ?? null,
                } as any,
              },
            });

        await this.recordManualApproveSellerTransactions(tx, {
          actorId,
          orderId: currentOrder.id,
          paymentId: payment.id,
          transactionId: payment.transactionId,
          note,
          items: currentOrder.items,
          existingSaleKeys,
          openDisputeItemIds,
        });

        await tx.cartItem.deleteMany({
          where: { cart: { userId: currentOrder.userId } },
        });
        const transactionNotifications =
          (await this.userNotificationService?.notifyOrderPaid(
            currentOrder.id,
            tx,
            {
              id: currentOrder.id,
              userId: currentOrder.userId,
              orderNumber: currentOrder.orderNumber,
              items: currentOrder.items.map((item) => ({
                id: item.id,
                productTitle: item.productTitle,
                seller: { userId: item.seller.userId },
              })),
            },
          )) ?? [];

        await tx.auditLog.create({
          data: {
            actorId,
            action: "ORDER_MANUAL_APPROVED",
            entityType: "order",
            entityId: currentOrder.id,
            metadata: {
              orderId: currentOrder.id,
              orderCode: currentOrder.orderNumber,
              amount: Number(currentOrder.total),
              paymentId: payment.id,
              note,
            },
          },
        });

        return { orderId: currentOrder.id, transactionNotifications };
      });
      orderId = result.orderId;
      realtimeNotifications = result.transactionNotifications;
    } catch (error) {
      this.logManualApproveError(id, error);

      if (error instanceof PrismaClientKnownRequestError) {
        if (error.code === "P2025") {
          throw new NotFoundException("Không tìm thấy đơn hàng.");
        }
        if (error.code === "P2002") {
          throw new BadRequestException(
            "Đơn hàng đã được xử lý một phần trước đó. Vui lòng tải lại danh sách đơn hàng rồi thử lại.",
          );
        }
        if (error.code === "P2003" || error.code === "P2014") {
          throw new BadRequestException(
            "Dữ liệu đơn hàng chưa đầy đủ nên chưa thể duyệt thủ công.",
          );
        }
      }

      throw error;
    }
    this.userNotificationService?.emitRealtime(realtimeNotifications);

    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        items: {
          include: { seller: { select: { id: true, shopName: true } } },
        },
        payments: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
        },
      },
    });

    return this.orderSerialize(order);
  }

  async reviews(query: AdminReviewQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { content: { contains: query.q } },
              { product: { title: { contains: query.q } } },
              { user: { email: { contains: query.q } } },
              { user: { fullName: { contains: query.q } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, fullName: true } },
          product: { select: { id: true, title: true, slug: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);
    return this.paginate(items, total, page, limit);
  }

  async hideReview(actorId: string, id: string) {
    const review = await this.prisma.review.update({
      where: { id },
      data: { status: ReviewStatus.hidden },
    });
    this.sellerRankingService?.invalidateCache();
    await this.recalculateProductRating(review.productId);
    await this.audit(actorId, "admin.review.hide", "review", id);
    return review;
  }

  async showReview(actorId: string, id: string) {
    const review = await this.prisma.review.update({
      where: { id },
      data: { status: ReviewStatus.visible },
    });
    this.sellerRankingService?.invalidateCache();
    await this.recalculateProductRating(review.productId);
    await this.audit(actorId, "admin.review.show", "review", id);
    return review;
  }

  async deleteReview(actorId: string, id: string) {
    const review = await this.prisma.review.update({
      where: { id },
      data: { deletedAt: new Date(), status: ReviewStatus.hidden },
    });
    this.sellerRankingService?.invalidateCache();
    await this.recalculateProductRating(review.productId);
    await this.audit(actorId, "admin.review.delete", "review", id);
    return { message: "Đã xóa đánh giá" };
  }

  async reports() {
    const [
      users,
      sellers,
      products,
      orders,
      paidSummary,
      monthlyRevenue,
      topProducts,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.sellerProfile.count({ where: { deletedAt: null } }),
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.order.count({ where: { deletedAt: null } }),
      this.prisma.order.aggregate({
        where: { status: OrderStatus.paid, deletedAt: null },
        _sum: { total: true },
      }),
      this.prisma.$queryRaw<Array<{ month: string; revenue: string }>>`
          SELECT DATE_FORMAT(COALESCE(paid_at, created_at), '%Y-%m') AS month,
                 COALESCE(SUM(total), 0) AS revenue
          FROM orders
          WHERE status = 'paid' AND deleted_at IS NULL
          GROUP BY DATE_FORMAT(COALESCE(paid_at, created_at), '%Y-%m')
          ORDER BY month ASC
        `,
      this.prisma.product.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          title: true,
          slug: true,
          salesCount: true,
          status: true,
          images: {
            orderBy: [
              { isThumbnail: "desc" },
              { sortOrder: "asc" },
              { id: "asc" },
            ],
            take: 1,
            select: { url: true },
          },
          seller: {
            select: { id: true, shopName: true, slug: true },
          },
        },
        orderBy: [{ salesCount: "desc" }, { id: "desc" }],
        take: 5,
      }),
    ]);
    return {
      users,
      sellers,
      products,
      orders,
      totalRevenue: Number(paidSummary._sum.total ?? 0),
      topProducts: topProducts.map((product) => ({
        id: product.id,
        title: product.title,
        slug: product.slug,
        salesCount: product.salesCount,
        status: product.status,
        thumbnail: product.images?.[0]?.url ?? null,
        seller: product.seller,
      })),
      monthlyRevenue: monthlyRevenue.map((item) => ({
        month: item.month,
        revenue: Number(item.revenue),
      })),
    };
  }

  async actionCounts(): Promise<AdminActionCountsResult> {
    this.databaseObservability?.setRequestOperation("admin_action_counts");
    return this.actionCountsCache.getOrLoad(
      () => this.computeActionCounts(),
      (access) =>
        this.databaseObservability?.recordCacheAccess(
          "admin_action_counts",
          access,
        ),
    );
  }

  private async computeActionCounts(): Promise<AdminActionCountsResult> {
    const [
      sellersPending,
      refundsActionable,
      sellerTransactionsPending,
      sellerTransactionsHeld,
      disputes,
      payoutStages,
      productReports,
      chatReports,
      pendingProducts,
      messengerConversationsActionable,
    ] = await Promise.all([
      this.observeDb("admin_action_counts.sellers_pending", () =>
        this.prisma.sellerProfile.count({
          where: { status: { in: [...ACTIONABLE_SELLER_STATUSES] } },
        }),
      ),
      this.observeDb("admin_action_counts.refunds_actionable", () =>
        this.prisma.refund.count({
          where: { status: { in: [...ACTIONABLE_REFUND_STATUSES] } },
        }),
      ),
      this.observeDb("admin_action_counts.seller_transactions_pending", () =>
        this.prisma.sellerTransaction.count({
          where: {
            type: SellerTransactionType.sale,
            status: SellerTransactionStatus.pending,
          },
        }),
      ),
      this.observeDb("admin_action_counts.seller_transactions_held", () =>
        this.prisma.sellerTransaction.count({
          where: {
            type: SellerTransactionType.sale,
            status: SellerTransactionStatus.held,
            OR: [
              { orderItemId: null },
              {
                orderItem: {
                  disputes: {
                    none: {
                      status: { in: [...ACTIONABLE_DISPUTE_STATUSES] },
                    },
                  },
                  refunds: {
                    none: {
                      status: { in: [...ACTIONABLE_REFUND_STATUSES] },
                    },
                  },
                },
              },
            ],
          },
        }),
      ),
      this.observeDb("admin_action_counts.disputes", () =>
        this.prisma.dispute.count({
          where: { status: { in: [...ACTIONABLE_DISPUTE_STATUSES] } },
        }),
      ),
      this.observeDb("admin_action_counts.payout_stages", () =>
        this.prisma.payoutRequest.groupBy({
          by: ["status"],
          where: {
            status: {
              in: [PayoutRequestStatus.pending, PayoutRequestStatus.approved],
            },
          },
          _count: { _all: true },
        }),
      ),
      this.observeDb("admin_action_counts.product_reports", () =>
        this.prisma.productReport.count({
          where: { status: { in: [...ACTIONABLE_PRODUCT_REPORT_STATUSES] } },
        }),
      ),
      this.observeDb("admin_action_counts.chat_reports", () =>
        this.prisma.conversationReport.count({
          where: { status: { in: [...ACTIONABLE_CHAT_REPORT_STATUSES] } },
        }),
      ),
      this.observeDb("admin_action_counts.pending_products", () =>
        this.prisma.product.count({
          where: { status: ProductStatus.pending, deletedAt: null },
        }),
      ),
      this.observeDb("admin_action_counts.messenger_handoffs", () =>
        this.prisma.messengerConversation.count({
          where: { status: MessengerConversationStatus.HUMAN_REQUIRED },
        }),
      ),
    ]);
    const reconciliation = await this.observeDb(
      "admin_action_counts.payout_reconciliation",
      () => this.prisma.payoutIssue.count({ where: { status: "OPEN" } }),
    );
    const pendingReview =
      payoutStages.find((stage) => stage.status === PayoutRequestStatus.pending)
        ?._count._all ?? 0;
    const approvedAwaitingPayment =
      payoutStages.find(
        (stage) => stage.status === PayoutRequestStatus.approved,
      )?._count._all ?? 0;
    const payouts = pendingReview + approvedAwaitingPayment + reconciliation;
    const sellerTransactionsActionable =
      sellerTransactionsPending + sellerTransactionsHeld;

    return {
      sellersPending,
      refundsActionable,
      sellerTransactionsActionable,
      disputes,
      payouts: {
        reconciliation,
        pendingReview,
        approvedAwaitingPayment,
        totalActionable: payouts,
      },
      productReports,
      chatReports,
      pendingProducts,
      messengerConversationsActionable,
      total:
        sellersPending +
        refundsActionable +
        sellerTransactionsActionable +
        disputes +
        payouts +
        productReports +
        chatReports +
        pendingProducts +
        messengerConversationsActionable,
    };
  }

  async chatReports(query: AdminChatReportQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = this.chatReportWhere(query);
    const [items, total, stats] = await Promise.all([
      this.prisma.conversationReport.findMany({
        where,
        include: this.chatReportInclude(false),
        orderBy: [
          {
            createdAt:
              query.sortOrder === "asc" ? ("asc" as const) : ("desc" as const),
          },
          {
            id:
              query.sortOrder === "asc" ? ("asc" as const) : ("desc" as const),
          },
        ],
        skip,
        take: limit,
      }),
      this.prisma.conversationReport.count({ where }),
      this.chatReportStats(),
    ]);

    return {
      ...this.paginate(
        items.map((item) => this.serializeChatReport(item, false)),
        total,
        page,
        limit,
      ),
      stats,
    };
  }

  async chatReport(
    actorId: string,
    id: string,
    query: AdminChatReportDetailQueryDto = {},
  ) {
    const item = await this.prisma.conversationReport.findUnique({
      where: { id },
      include: this.chatReportInclude(false),
    });
    if (!item) {
      throw new NotFoundException("Không tìm thấy báo cáo chat.");
    }

    await this.audit(
      actorId,
      "admin.chat_report.view",
      "conversation_report",
      id,
      {
        conversationId: item.conversationId,
      },
    );

    const messagePage = await this.adminChatMessages(item.conversation, query);

    return this.serializeChatReport(
      {
        ...item,
        conversation: {
          ...item.conversation,
          messages: messagePage.messages,
          messagePage: messagePage.page,
        },
      },
      true,
    );
  }

  async updateChatReportStatus(
    actorId: string,
    id: string,
    dto: UpdateChatReportStatusDto,
  ) {
    const existing = await this.prisma.conversationReport.findUnique({
      where: { id },
      select: { conversationId: true },
    });
    if (!existing) {
      throw new NotFoundException("Không tìm thấy báo cáo chat.");
    }

    let report;
    try {
      report = await this.prisma.conversationReport.update({
        where: { id },
        data: {
          status: dto.status,
          adminNote: dto.adminNote?.trim() || null,
          openKey:
            dto.status === ConversationReportStatus.OPEN ||
            dto.status === ConversationReportStatus.PROCESSING
              ? existing.conversationId
              : null,
        },
        include: this.chatReportInclude(false),
      });
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new BadRequestException(
          "Cuộc trò chuyện này đã có báo cáo đang chờ xử lý.",
        );
      }
      throw error;
    }

    await this.audit(
      actorId,
      "admin.chat_report.status",
      "conversation_report",
      id,
      {
        conversationId: report.conversationId,
        status: dto.status,
      },
    );

    if (
      dto.status === ConversationReportStatus.RESOLVED ||
      dto.status === ConversationReportStatus.REJECTED
    ) {
      await this.notifyChatReportResolved(actorId, report);
    }

    return this.serializeChatReport(report, false);
  }

  async lockChatConversation(
    actorId: string,
    id: string,
    dto: LockChatConversationDto,
  ) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
      include: this.chatConversationInclude(false),
    });
    if (!conversation) {
      throw new NotFoundException("Không tìm thấy cuộc trò chuyện.");
    }
    if (!conversation.reports.length) {
      throw new BadRequestException(
        "Quản trị viên chỉ được khóa chat khi cuộc trò chuyện đã có báo cáo.",
      );
    }
    if (conversation.isLocked) {
      throw new BadRequestException("Cuộc trò chuyện đã bị khóa.");
    }

    const updated = await this.prisma.conversation.update({
      where: { id },
      data: {
        isLocked: true,
        lockedAt: new Date(),
        lockedByAdminId: actorId,
        lockReason: dto.reason?.trim() || null,
      },
      include: this.chatConversationInclude(false),
    });

    await this.audit(
      actorId,
      "admin.chat_conversation.lock",
      "conversation",
      id,
      {
        reason: dto.reason ?? null,
        reportIds: updated.reports.map((report) => report.id),
      },
    );
    await this.notifyConversationLocked(updated);

    return this.serializeAdminConversation(updated, false);
  }

  async unlockChatConversation(actorId: string, id: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
      include: this.chatConversationInclude(false),
    });
    if (!conversation) {
      throw new NotFoundException("Không tìm thấy cuộc trò chuyện.");
    }
    if (!conversation.reports.length) {
      throw new BadRequestException(
        "Quản trị viên chỉ được mở khóa chat khi cuộc trò chuyện đã có báo cáo.",
      );
    }

    const updated = await this.prisma.conversation.update({
      where: { id },
      data: {
        isLocked: false,
        lockedAt: null,
        lockedByAdminId: null,
        lockReason: null,
      },
      include: this.chatConversationInclude(false),
    });

    await this.audit(
      actorId,
      "admin.chat_conversation.unlock",
      "conversation",
      id,
      {
        reportIds: updated.reports.map((report) => report.id),
      },
    );

    return this.serializeAdminConversation(updated, false);
  }

  async auditLogs(query: AuditLogQueryDto) {
    const { page, limit, skip } = this.page(query);
    const where = this.auditLogWhere(query);
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          actor: {
            select: {
              id: true,
              email: true,
              fullName: true,
              role: { select: { name: true } },
            },
          },
        },
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return this.paginate(
      items.map((item) => this.serializeAuditLog(item)),
      total,
      page,
      limit,
    );
  }

  async auditLog(id: string) {
    const item = await this.prisma.auditLog.findUnique({
      where: { id },
      include: {
        actor: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: { select: { name: true } },
          },
        },
      },
    });
    if (!item) throw new NotFoundException("Không tìm thấy nhật ký hệ thống");
    return this.serializeAuditLog(item);
  }

  private chatReportWhere(query: AdminChatReportQueryDto) {
    const createdAt =
      query.fromDate || query.toDate
        ? {
            ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
            ...(query.toDate ? { lte: this.endOfDay(query.toDate) } : {}),
          }
        : undefined;

    return {
      ...(query.status ? { status: query.status } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(query.q
        ? {
            OR: [
              { id: { contains: query.q } },
              { conversationId: { contains: query.q } },
              { reason: { contains: query.q } },
              {
                reporter: {
                  is: {
                    OR: [
                      { email: { contains: query.q } },
                      { fullName: { contains: query.q } },
                      { username: { contains: query.q } },
                    ],
                  },
                },
              },
              {
                conversation: {
                  is: {
                    OR: [
                      {
                        buyer: {
                          is: {
                            OR: [
                              { email: { contains: query.q } },
                              { fullName: { contains: query.q } },
                              { username: { contains: query.q } },
                            ],
                          },
                        },
                      },
                      {
                        seller: {
                          is: {
                            OR: [
                              { shopName: { contains: query.q } },
                              {
                                user: {
                                  is: {
                                    OR: [
                                      { email: { contains: query.q } },
                                      { fullName: { contains: query.q } },
                                      { username: { contains: query.q } },
                                    ],
                                  },
                                },
                              },
                            ],
                          },
                        },
                      },
                      {
                        product: {
                          is: { title: { contains: query.q } },
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };
  }

  private async adminChatMessages(
    conversation: any,
    query: AdminChatReportDetailQueryDto,
  ) {
    const limit = query.messageLimit ?? 50;
    const cursor = query.beforeMessageId
      ? await this.prisma.message.findFirst({
          where: {
            id: query.beforeMessageId,
            conversationId: conversation.id,
          },
          select: { id: true, createdAt: true },
        })
      : null;

    if (query.beforeMessageId && !cursor) {
      throw new BadRequestException("Mốc tải tin nhắn cũ không hợp lệ.");
    }

    const cursorWhere = cursor
      ? {
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { lt: cursor.id } },
          ],
        }
      : {};

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId: conversation.id,
        ...cursorWhere,
      },
      include: {
        sender: {
          select: {
            id: true,
            email: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const hasMore = messages.length > limit;
    const pageMessages = hasMore ? messages.slice(0, limit) : messages;
    const orderedMessages = pageMessages.reverse();

    return {
      messages: orderedMessages.map((message) =>
        this.serializeAdminMessage(message, conversation),
      ),
      page: {
        limit,
        hasMore,
        nextCursor: hasMore ? (orderedMessages[0]?.id ?? null) : null,
      },
    };
  }

  private chatReportInclude(withMessages: boolean) {
    return {
      reporter: {
        select: {
          id: true,
          email: true,
          fullName: true,
          username: true,
          avatarUrl: true,
        },
      },
      conversation: {
        include: this.chatConversationInclude(withMessages),
      },
    };
  }

  private chatConversationInclude(withMessages: boolean) {
    return {
      buyer: {
        select: {
          id: true,
          email: true,
          fullName: true,
          username: true,
          avatarUrl: true,
        },
      },
      seller: {
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      },
      product: {
        include: {
          images: {
            orderBy: [
              { isThumbnail: "desc" as const },
              { sortOrder: "asc" as const },
            ],
            take: 1,
            select: { url: true },
          },
          category: { select: { id: true, name: true, slug: true } },
        },
      },
      reports: {
        select: { id: true, status: true, createdAt: true },
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
      },
      ...(withMessages
        ? {
            messages: {
              include: {
                sender: {
                  select: {
                    id: true,
                    email: true,
                    fullName: true,
                    username: true,
                    avatarUrl: true,
                  },
                },
              },
              orderBy: [
                { createdAt: "desc" as const },
                { id: "desc" as const },
              ],
              take: 100,
            },
          }
        : {}),
    };
  }

  private async chatReportStats() {
    const grouped = await this.prisma.conversationReport.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
    const initial = {
      total: 0,
      open: 0,
      processing: 0,
      resolved: 0,
      rejected: 0,
    };
    return grouped.reduce((stats, item) => {
      const count = item._count._all;
      stats.total += count;
      if (item.status === ConversationReportStatus.OPEN) stats.open = count;
      if (item.status === ConversationReportStatus.PROCESSING) {
        stats.processing = count;
      }
      if (item.status === ConversationReportStatus.RESOLVED) {
        stats.resolved = count;
      }
      if (item.status === ConversationReportStatus.REJECTED) {
        stats.rejected = count;
      }
      return stats;
    }, initial);
  }

  private serializeChatReport(report: any, withMessages: boolean) {
    return {
      id: report.id,
      conversationId: report.conversationId,
      reporterId: report.reporterId,
      reason: report.reason,
      status: report.status,
      adminNote: report.adminNote,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      reporter: this.serializeChatUser(report.reporter),
      conversation: this.serializeAdminConversation(
        report.conversation,
        withMessages,
      ),
    };
  }

  private serializeAdminConversation(conversation: any, withMessages: boolean) {
    const messages = withMessages
      ? [...(conversation.messages ?? [])]
          .reverse()
          .map((message) => this.serializeAdminMessage(message, conversation))
      : undefined;

    return {
      id: conversation.id,
      buyerId: conversation.buyerId,
      sellerId: conversation.sellerId,
      productId: conversation.productId,
      lastMessage: conversation.lastMessage,
      lastMessageAt: conversation.lastMessageAt,
      buyerUnreadCount: conversation.buyerUnreadCount,
      sellerUnreadCount: conversation.sellerUnreadCount,
      isLocked: conversation.isLocked,
      lockedAt: conversation.lockedAt,
      lockReason: conversation.lockReason,
      buyer: this.serializeChatUser(conversation.buyer),
      seller: {
        id: conversation.seller.id,
        userId: conversation.seller.userId,
        shopName: conversation.seller.shopName,
        slug: conversation.seller.slug,
        avatarUrl: conversation.seller.avatarUrl,
        user: this.serializeChatUser(conversation.seller.user),
      },
      product: {
        id: conversation.product.id,
        title: conversation.product.title,
        slug: conversation.product.slug,
        price: Number(conversation.product.price),
        thumbnailUrl: conversation.product.images?.[0]?.url ?? null,
        category: conversation.product.category ?? null,
      },
      messages,
      messagePage: conversation.messagePage,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    };
  }

  private serializeAdminMessage(message: any, conversation: any) {
    const receiverId =
      message.senderId === conversation.buyerId
        ? conversation.seller.userId
        : conversation.buyerId;
    const images = this.serializeAdminMessageImages(message);
    const primaryImage = images[0];

    return {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      receiverId,
      buyerId: conversation.buyerId,
      sellerId: conversation.sellerId,
      sellerUserId: conversation.seller.userId,
      type: message.type,
      text: message.content,
      content: message.content,
      image: primaryImage?.url ?? null,
      imageUrl: primaryImage?.url ?? null,
      images,
      isRead: message.isRead,
      readAt: message.readAt,
      isPinned: message.isPinned,
      pinnedAt: message.pinnedAt,
      pinnedBy: message.pinnedBy,
      isRevoked: message.isRevoked,
      revokedAt: message.revokedAt,
      revokedBy: message.revokedBy,
      sender: this.serializeChatUser(message.sender),
      createdAt: message.createdAt,
    };
  }

  private serializeAdminMessageImages(message: any) {
    if (Array.isArray(message.imageMeta) && message.imageMeta.length > 0) {
      return message.imageMeta
        .filter((image: any) => image?.url)
        .map((image: any) => ({
          url: image.url,
          mimeType: image.mimeType ?? null,
          size: image.size ?? null,
        }));
    }

    if (!message.imageUrl) return [];

    return [
      {
        url: message.imageUrl,
        mimeType: message.imageMimeType ?? null,
        size: message.imageSize ?? null,
      },
    ];
  }

  private serializeChatUser(user: any) {
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      username: user.username,
      avatarUrl: user.avatarUrl,
    };
  }

  private async notifyChatReportResolved(actorId: string, report: any) {
    try {
      await this.mailService.sendNotificationEmail({
        to: report.reporter.email,
        name: report.reporter.fullName ?? report.reporter.username,
        subject: "Báo cáo chat của bạn đã được cập nhật",
        heading: "Báo cáo của bạn đã được xử lý",
        intro: "Cảm ơn bạn đã báo cáo cuộc trò chuyện có dấu hiệu vi phạm.",
        body:
          report.status === ConversationReportStatus.RESOLVED
            ? "Quản trị viên đã xem xét và xử lý báo cáo này."
            : "Quản trị viên đã xem xét và từ chối báo cáo này.",
        ctaLabel: "Xem tin nhắn",
        ctaUrl: `${this.frontendUrl()}/messages/${report.conversationId}`,
        note: report.adminNote ?? undefined,
      });
      await this.audit(
        actorId,
        "chat_report.email.resolved.sent",
        "conversation_report",
        report.id,
      );
    } catch (error) {
      this.logger.warn(
        `Khong the gui email xu ly report chat ${report.id}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
  }

  private async notifyConversationLocked(conversation: any) {
    const recipients = [
      {
        to: conversation.buyer.email,
        name: conversation.buyer.fullName ?? conversation.buyer.username,
      },
      {
        to: conversation.seller.user.email,
        name:
          conversation.seller.shopName ??
          conversation.seller.user.fullName ??
          conversation.seller.user.username,
      },
    ];

    await Promise.all(
      recipients.map(async (recipient) => {
        try {
          await this.mailService.sendNotificationEmail({
            to: recipient.to,
            name: recipient.name,
            subject: "Cuộc trò chuyện của bạn đã bị khóa",
            heading: "Cuộc trò chuyện đã bị khóa",
            intro:
              "Cuộc trò chuyện của bạn đã bị khóa do vi phạm quy định của nền tảng.",
            body: "Bạn vẫn có thể xem lại lịch sử tin nhắn, nhưng không thể gửi thêm tin nhắn trong cuộc trò chuyện này.",
            ctaLabel: "Xem cuộc trò chuyện",
            ctaUrl: `${this.frontendUrl()}/messages/${conversation.id}`,
            note: conversation.lockReason ?? undefined,
          });
        } catch (error) {
          this.logger.warn(
            `Khong the gui email khoa chat ${conversation.id} cho ${recipient.to}: ${
              error instanceof Error ? error.message : "unknown error"
            }`,
          );
        }
      }),
    );
  }

  private frontendUrl() {
    return (process.env.FRONTEND_URL || "http://localhost:3000").replace(
      /\/+$/,
      "",
    );
  }

  private async audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId?: string,
    metadata?: unknown,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        metadata: metadata as any,
      },
    });
  }

  private async notifySellerSaleSuccess(orderId: string, actorId: string) {
    const existingEmailAudit = await this.prisma.auditLog.findFirst({
      where: {
        action: "seller.email.sale_success.sent",
        entityType: "order",
        entityId: orderId,
      },
      select: { id: true },
    });
    if (existingEmailAudit) return;

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: {
            seller: {
              include: {
                user: {
                  select: {
                    email: true,
                    fullName: true,
                    username: true,
                  },
                },
              },
            },
          },
        },
        sellerTransactions: {
          where: { type: SellerTransactionType.sale },
          select: {
            id: true,
            sellerId: true,
            orderItemId: true,
            grossAmount: true,
            platformFee: true,
            netAmount: true,
          },
        },
      },
    });

    if (!order?.items.length) return;

    const itemsBySeller = new Map<
      string,
      {
        to: string;
        sellerName: string;
        items: Array<{
          productName: string;
          grossAmount: number;
          platformFee: number;
          netAmount: number;
        }>;
        transactionIds: string[];
      }
    >();

    for (const item of order.items) {
      const transaction = order.sellerTransactions.find(
        (entry) =>
          entry.orderItemId === item.id && entry.sellerId === item.sellerId,
      );
      const seller = item.seller;
      const grossAmount = Number(transaction?.grossAmount ?? item.totalPrice);
      const platformFee = Number(transaction?.platformFee ?? 0);
      const netAmount = Number(
        transaction?.netAmount ?? grossAmount - platformFee,
      );
      const current = itemsBySeller.get(item.sellerId) ?? {
        to: seller.user.email,
        sellerName:
          seller.shopName ||
          seller.user.fullName ||
          seller.user.username ||
          seller.user.email,
        items: [],
        transactionIds: [],
      };

      current.items.push({
        productName: item.productTitle,
        grossAmount,
        platformFee,
        netAmount,
      });
      if (transaction?.id) current.transactionIds.push(transaction.id);
      itemsBySeller.set(item.sellerId, current);
    }

    for (const [sellerId, payload] of itemsBySeller.entries()) {
      try {
        await this.mailService.sendSellerSaleSuccessEmail({
          to: payload.to,
          sellerName: payload.sellerName,
          orderCode: order.orderNumber,
          items: payload.items,
          transactionDate: order.paidAt ?? order.updatedAt,
        });
        await this.prisma.auditLog.create({
          data: {
            actorId,
            action: "seller.email.sale_success.sent",
            entityType: "order",
            entityId: order.id,
            metadata: {
              sellerId,
              orderNumber: order.orderNumber,
              itemCount: payload.items.length,
              sellerTransactionIds: payload.transactionIds,
              source: "admin_manual_approval",
            },
          },
        });
      } catch (error) {
        this.logger.warn(
          `Khong the gui email thong bao ban hang cho seller ${sellerId}: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      }
    }
  }

  private async recordManualApproveSellerTransactions(
    tx: any,
    params: {
      actorId: string;
      orderId: string;
      paymentId: string;
      transactionId?: string | null;
      note?: string;
      items: Array<{
        id: string;
        sellerId: string;
        productId: string;
        quantity: number;
        totalPrice: unknown;
      }>;
      existingSaleKeys: Set<string>;
      openDisputeItemIds: Set<string>;
    },
  ) {
    const sellerIds = Array.from(
      new Set(params.items.map((item) => item.sellerId)),
    ).sort();
    await tx.sellerWallet.createMany({
      data: sellerIds.map((sellerId) => ({ sellerId })),
      skipDuplicates: true,
    });
    const wallets = await tx.sellerWallet.findMany({
      where: { sellerId: { in: sellerIds } },
      select: { id: true, sellerId: true },
    });
    const walletBySellerId = new Map<string, { id: string; sellerId: string }>(
      (wallets as Array<{ id: string; sellerId: string }>).map((wallet) => [
        wallet.sellerId,
        wallet,
      ]),
    );
    const platformFeeRate = this.platformFeeRate();
    const availableAt = new Date(
      Date.now() + this.sellerTransactionHoldDays() * 24 * 60 * 60 * 1000,
    );
    const candidates = params.items.flatMap((item) => {
      const saleKey = `${item.id}:${item.sellerId}`;
      if (params.existingSaleKeys.has(saleKey)) return [];
      const wallet = walletBySellerId.get(item.sellerId);
      if (!wallet) return [];

      const grossAmount = Number(item.totalPrice);
      const platformFee = this.platformFee(grossAmount, platformFeeRate);
      const netAmount = grossAmount - platformFee;
      return [
        {
          id: randomUUID(),
          sellerId: item.sellerId,
          walletId: wallet.id,
          orderId: params.orderId,
          orderItemId: item.id,
          productId: item.productId,
          paymentId: params.paymentId,
          grossAmount,
          platformFee,
          platformFeeRate,
          netAmount,
          type: SellerTransactionType.sale,
          status: params.openDisputeItemIds.has(item.id)
            ? SellerTransactionStatus.held
            : SellerTransactionStatus.pending,
          availableAt,
          quantity: item.quantity,
          metadata: {
            source: "admin_manual_approval",
            transactionId: params.transactionId,
            approvedByAdminId: params.actorId,
            note: params.note,
          } as any,
        },
      ];
    });
    if (!candidates.length) return;

    await tx.sellerTransaction.createMany({
      data: candidates.map(({ quantity: _quantity, ...item }) => item),
      skipDuplicates: true,
    });
    const inserted = await tx.sellerTransaction.findMany({
      where: { id: { in: candidates.map((item) => item.id) } },
      select: { id: true },
    });
    const insertedIds = new Set(inserted.map((item) => item.id));
    const insertedCandidates = candidates.filter((item) =>
      insertedIds.has(item.id),
    );
    const walletMovements = new Map<
      string,
      { total: number; pending: number; held: number }
    >();
    const productIncrements = new Map<string, number>();
    for (const item of insertedCandidates) {
      const movement = walletMovements.get(item.walletId) ?? {
        total: 0,
        pending: 0,
        held: 0,
      };
      movement.total += item.netAmount;
      if (item.status === SellerTransactionStatus.held) {
        movement.held += item.netAmount;
      } else {
        movement.pending += item.netAmount;
      }
      walletMovements.set(item.walletId, movement);
      productIncrements.set(
        item.productId,
        (productIncrements.get(item.productId) ?? 0) + item.quantity,
      );
      params.existingSaleKeys.add(`${item.orderItemId}:${item.sellerId}`);
    }

    for (const [walletId, movement] of Array.from(walletMovements).sort(
      ([left], [right]) => left.localeCompare(right),
    )) {
      await tx.sellerWallet.update({
        where: { id: walletId },
        data: {
          totalRevenue: { increment: movement.total },
          ...(movement.pending
            ? { pendingBalance: { increment: movement.pending } }
            : {}),
          ...(movement.held
            ? { heldBalance: { increment: movement.held } }
            : {}),
        },
      });
    }

    const commissionAudits = insertedCandidates.filter(
      (item) => item.platformFee > 0,
    );
    if (commissionAudits.length) {
      await tx.auditLog.createMany({
        data: commissionAudits.map((item) => ({
          action: "platform.commission.applied",
          entityType: "seller_transaction",
          entityId: item.id,
          metadata: {
            orderId: params.orderId,
            orderItemId: item.orderItemId,
            sellerId: item.sellerId,
            grossAmount: item.grossAmount,
            platformFee: item.platformFee,
            platformFeeRate,
            netAmount: item.netAmount,
            source: "admin_manual_approval",
          },
        })),
      });
    }

    if (productIncrements.size) {
      await tx.$executeRaw(Prisma.sql`
        UPDATE products
        SET sales_count = sales_count + CASE id
          ${Prisma.join(
            Array.from(
              productIncrements,
              ([productId, quantity]) =>
                Prisma.sql`WHEN ${productId} THEN ${quantity}`,
            ),
            " ",
          )}
          ELSE 0
        END
        WHERE id IN (${Prisma.join(Array.from(productIncrements.keys()))})
      `);
    }
  }

  private platformFee(amount: number, rate = this.platformFeeRate()) {
    const fee = rate <= 1 ? amount * rate : (amount * rate) / 100;
    return Math.round(fee);
  }

  private platformFeeRate() {
    const value = Number(
      process.env.PLATFORM_COMMISSION_RATE ?? process.env.PLATFORM_FEE_RATE,
    );
    if (!Number.isFinite(value) || value < 0) return 10;
    return value;
  }

  private sellerTransactionHoldDays() {
    const value = Number(process.env.SELLER_TRANSACTION_HOLD_DAYS ?? 7);
    return Number.isFinite(value) && value >= 0 ? value : 7;
  }

  private logManualApproveError(orderId: string, error: unknown) {
    const detail =
      error instanceof PrismaClientKnownRequestError
        ? {
            orderId,
            errorCode: error.code,
            errorMessage: error.message,
            meta: error.meta,
          }
        : {
            orderId,
            errorCode: undefined,
            errorMessage:
              error instanceof Error ? error.message : "unknown error",
            meta: undefined,
          };

    this.logger.error(`[manual-approve] failed ${JSON.stringify(detail)}`);
  }

  private page(query: AdminQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    return { page, limit, skip: (page - 1) * limit };
  }

  private sellerInclude() {
    return {
      user: {
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          status: true,
          role: { select: { name: true } },
        },
      },
      _count: {
        select: {
          products: true,
          orderItems: true,
          disputes: true,
          payoutRequests: true,
        },
      },
    };
  }

  private sellerStatusAuditAction(
    previousStatus: SellerStatus,
    newStatus: SellerStatus,
  ) {
    if (newStatus === SellerStatus.approved) {
      return previousStatus === SellerStatus.pending
        ? "admin.seller.approved"
        : "admin.seller.restored";
    }
    if (newStatus === SellerStatus.rejected) return "admin.seller.rejected";
    if (newStatus === SellerStatus.suspended) return "admin.seller.suspended";
    return "admin.seller.reopened";
  }

  private auditLogWhere(query: AuditLogQueryDto) {
    const createdAt =
      query.fromDate || query.toDate
        ? {
            ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
            ...(query.toDate ? { lte: this.endOfDay(query.toDate) } : {}),
          }
        : undefined;

    return {
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(query.q
        ? {
            OR: [
              { action: { contains: query.q } },
              { entityType: { contains: query.q } },
              { entityId: { contains: query.q } },
              {
                actor: {
                  is: {
                    OR: [
                      { email: { contains: query.q } },
                      { fullName: { contains: query.q } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };
  }

  private endOfDay(value: string) {
    const date = new Date(value);
    date.setHours(23, 59, 59, 999);
    return date;
  }

  private serializeAuditLog(log: any) {
    return {
      id: log.id,
      actorId: log.actorId,
      actorEmail: log.actor?.email ?? null,
      actorRole: log.actor?.role?.name ?? null,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      metadata: log.metadata,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      createdAt: log.createdAt,
      actor: log.actor
        ? {
            id: log.actor.id,
            email: log.actor.email,
            fullName: log.actor.fullName,
            role: log.actor.role?.name ?? null,
          }
        : null,
    };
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

  private observeDb<T>(operation: string, callback: () => Promise<T>) {
    return this.databaseObservability
      ? this.databaseObservability.measureOperation(operation, callback)
      : callback();
  }

  private adminActionCountsCacheTtlMs() {
    const configured = Number(
      this.configService?.get<string>("ADMIN_ACTION_COUNTS_CACHE_TTL_MS") ??
        process.env.ADMIN_ACTION_COUNTS_CACHE_TTL_MS ??
        10_000,
    );
    if (!Number.isFinite(configured)) return 10_000;
    return Math.min(60_000, Math.max(0, Math.trunc(configured)));
  }

  private serializeAdminProductFile(
    file: {
      id: string;
      productId: string;
      originalName: string;
      fileExt: string;
      mimeType: string;
      size: number;
      version: string | null;
      changelog: string | null;
      isActive: boolean;
      publishedAt: Date | null;
      createdAt: Date;
    },
    currentProductFileId: string | null,
  ) {
    const isCurrent = file.id === currentProductFileId;
    return {
      id: file.id,
      productId: file.productId,
      originalName: file.originalName,
      fileExt: file.fileExt,
      mimeType: file.mimeType,
      size: file.size,
      version: file.version,
      changelog: file.changelog,
      isActive: file.isActive,
      isCurrent,
      state: isCurrent ? "current" : "historical",
      publishedAt: file.publishedAt,
      createdAt: file.createdAt,
    };
  }

  private isMissingStorageObject(error: unknown) {
    if (!error || typeof error !== "object") return false;
    const candidate = error as {
      name?: string;
      code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    return (
      candidate.name === "NoSuchKey" ||
      candidate.code === "NoSuchKey" ||
      candidate.code === "NotFound" ||
      candidate.$metadata?.httpStatusCode === 404
    );
  }

  private storageErrorCode(error: unknown) {
    if (!error || typeof error !== "object") return "UNKNOWN_STORAGE_ERROR";
    const candidate = error as {
      name?: string;
      code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    return (
      candidate.code ||
      candidate.name ||
      (candidate.$metadata?.httpStatusCode
        ? `HTTP_${candidate.$metadata.httpStatusCode}`
        : "UNKNOWN_STORAGE_ERROR")
    );
  }

  private product(product: any) {
    const { files = [], currentProductFile = null, ...rest } = product;
    return {
      ...rest,
      price: Number(product.price),
      averageRating: Number(product.averageRating),
      currentVersion: currentProductFile,
      versions: files,
    };
  }

  private serializeOrderBase(order: any) {
    return {
      ...order,
      subtotal: Number(order.subtotal),
      discountTotal: Number(order.discountTotal),
      total: Number(order.total),
    };
  }

  private orderSerialize(order: any) {
    return {
      ...this.serializeOrderBase(order),
      items: order.items.map((item: any) => ({
        ...item,
        unitPrice: Number(item.unitPrice),
        totalPrice: Number(item.totalPrice),
      })),
      payments: order.payments.map((payment: any) => ({
        ...payment,
        amount: Number(payment.amount),
      })),
    };
  }

  private async recalculateProductRating(productId: string) {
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

  private slugify(value: string) {
    return value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  private async uniqueCategorySlug(name: string, excludeId?: string) {
    const base = this.slugify(name);
    let slug = base;
    let index = 1;
    while (
      await this.prisma.category.findFirst({
        where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) },
      })
    ) {
      slug = `${base}-${index}`;
      index += 1;
    }
    return slug;
  }
}
