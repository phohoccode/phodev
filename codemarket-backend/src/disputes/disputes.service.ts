import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DisputeAuthorRole,
  DisputeStatus,
  OrderStatus,
  Prisma,
  RefundStatus,
  RoleName,
} from "@prisma/client";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { randomUUID } from "crypto";
import type { PrivateFileStream } from "../storage/storage.interface";
import { PrismaService } from "../prisma/prisma.service";
import { AdminNotificationService } from "../notifications/admin-notification.service";
import { UserNotificationService } from "../notifications/user-notification.service";
import type { RealtimeNotification } from "../notifications/user-notification-realtime.service";
import { SellerApprovalService } from "../seller/seller-approval.service";
import { WalletService } from "../wallet/wallet.service";
import { CreateDisputeCommentDto } from "./dto/create-dispute-comment.dto";
import { CreateDisputeDto } from "./dto/create-dispute.dto";
import { DisputeQueryDto } from "./dto/dispute-query.dto";
import { OrderQueryDto } from "../orders/dto/order-query.dto";
import {
  DisputeResolutionOutcome,
  UpdateDisputeDto,
} from "./dto/update-dispute.dto";
import {
  createDisputeAttachmentMetadata,
  type DisputeAttachmentMetadata,
  normalizeDisputeAttachmentMetadata,
  toPublicDisputeAttachmentMetadata,
} from "./attachments/dispute-attachment.metadata";
import { DisputeAttachmentCleanupService } from "./attachments/dispute-attachment-cleanup.service";
import {
  resolveDisputeAttachmentLimits,
  validateDisputeAttachmentFiles,
} from "./attachments/dispute-attachment.validation";
import { StorageService } from "../storage/storage.service";
import { isDisputeStorageKeyForDispute } from "../storage/storage-key.util";
import type { StorageUploadFile } from "../storage/storage.interface";

@Injectable()
export class DisputesService {
  private static readonly COMMENT_PREVIEW_LIMIT = 20;
  private readonly logger = new Logger(DisputesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly adminNotificationService: AdminNotificationService,
    private readonly sellerApprovalService: SellerApprovalService,
    private readonly walletService: WalletService,
    @Optional() private readonly storageService?: StorageService,
    @Optional()
    private readonly attachmentCleanupService?: DisputeAttachmentCleanupService,
    @Optional() private readonly configService?: ConfigService,
    @Optional()
    private readonly userNotificationService?: UserNotificationService,
  ) {}

  async create(
    buyerId: string,
    dto: CreateDisputeDto,
    files: readonly StorageUploadFile[] = [],
  ) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: dto.orderId,
        userId: buyerId,
        status: OrderStatus.paid,
        deletedAt: null,
      },
      include: { items: { where: { id: dto.orderItemId } } },
    });
    if (!order)
      throw new BadRequestException(
        "Chỉ đơn hàng đã thanh toán mới có thể tạo tranh chấp.",
      );
    const item = order.items[0];
    if (!item)
      throw new NotFoundException("Không tìm thấy sản phẩm trong đơn hàng.");

    const existing = await this.prisma.dispute.findUnique({
      where: { orderItemId_buyerId: { orderItemId: item.id, buyerId } },
      select: { id: true },
    });
    if (existing)
      throw new ConflictException("Bạn đã tạo tranh chấp cho sản phẩm này.");

    validateDisputeAttachmentFiles(
      files,
      resolveDisputeAttachmentLimits(this.configService),
    );

    const disputeId = randomUUID();
    const uploadedObjects: Array<{ key: string }> = [];
    const attachmentMetadata: DisputeAttachmentMetadata[] = [];

    try {
      const storageService = this.storageService;
      if (files.length > 0) {
        if (!storageService || !this.attachmentCleanupService) {
          throw new InternalServerErrorException(
            "Kho lưu trữ tệp đính kèm tranh chấp chưa sẵn sàng.",
          );
        }
        for (const file of files) {
          const stored = await storageService.uploadDisputeAttachment(
            file,
            disputeId,
          );
          uploadedObjects.push({ key: stored.key });
          attachmentMetadata.push(createDisputeAttachmentMetadata(stored));
        }
      }

      const realtimeNotifications = await this.prisma.$transaction(
        async (tx) => {
          await this.walletService.holdSaleTransactionForDispute(tx, item.id);
          const created = await tx.dispute.create({
            data: {
              id: disputeId,
              orderId: order.id,
              orderItemId: item.id,
              productId: item.productId,
              buyerId,
              sellerId: item.sellerId,
              reason: dto.reason,
              description: dto.description,
              status: DisputeStatus.open,
              comments: {
                create: {
                  authorId: buyerId,
                  authorRole: DisputeAuthorRole.buyer,
                  message: dto.description,
                  ...(attachmentMetadata.length > 0
                    ? {
                        attachments:
                          attachmentMetadata as Prisma.InputJsonValue,
                      }
                    : {}),
                },
              },
            },
          });
          await this.adminNotificationService.disputeOpened(created.id, {
            prisma: tx,
            required: true,
          });
          return (
            (await this.userNotificationService?.notifyDisputeOpened(
              created.id,
              tx,
            )) ?? []
          );
        },
      );
      this.userNotificationService?.emitRealtime(
        realtimeNotifications as RealtimeNotification[],
      );
    } catch (error) {
      await this.cleanupUploadedAttachments(uploadedObjects, "create_dispute");
      if (this.isDuplicateDisputeError(error)) {
        throw new ConflictException(
          "Sản phẩm trong đơn hàng này đã có tranh chấp.",
        );
      }
      throw error;
    }

    const dispute = await this.prisma.dispute.findUniqueOrThrow({
      where: { id: disputeId },
      include: this.include(),
    });

    return this.serialize(dispute, 'buyer');
  }

  private isDuplicateDisputeError(error: unknown) {
    const target: unknown[] =
      error instanceof PrismaClientKnownRequestError
        ? Array.isArray(error.meta?.target)
          ? error.meta.target
          : typeof error.meta?.target === "string"
            ? [error.meta.target]
            : []
        : [];

    return (
      error instanceof PrismaClientKnownRequestError &&
      error.code === "P2002" &&
      target.some((field) =>
        ["orderItemId", "buyerId", "order_item_id", "buyer_id"].includes(
          String(field),
        ),
      )
    );
  }

  async listForUser(
    userId: string,
    role: RoleName,
    scope: "buyer" | "seller" | "admin",
    query: DisputeQueryDto,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: any = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { description: { contains: query.q } },
              { product: { title: { contains: query.q } } },
              { order: { orderNumber: { contains: query.q } } },
            ],
          }
        : {}),
    };

    if (scope === "buyer") where.buyerId = userId;
    if (scope === "seller")
      where.sellerId = (await this.requireSeller(userId)).id;
    if (scope === "admin" && role !== RoleName.admin)
      throw new ForbiddenException("Chỉ quản trị viên mới có quyền thực hiện thao tác này.");

    const [items, total] = await Promise.all([
      this.prisma.dispute.findMany({
        where,
        include: this.include(),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.dispute.count({ where }),
    ]);

    return this.paginate(
      items.map((item) => this.serialize(item, scope)),
      total,
      page,
      limit,
    );
  }

  async get(userId: string, role: RoleName, id: string) {
    const [dispute, commentsTotal] = await Promise.all([
      this.prisma.dispute.findUnique({
        where: { id },
        include: this.include(true),
      }),
      this.prisma.disputeComment.count({ where: { disputeId: id } }),
    ]);
    if (!dispute) throw new NotFoundException("Không tìm thấy tranh chấp.");
    await this.assertCanView(userId, role, dispute);
    return this.serialize(
      dispute,
      role === RoleName.admin ? 'admin' : role === RoleName.seller ? 'seller' : 'buyer',
      commentsTotal,
    );
  }

  async listCommentsPage(
    userId: string,
    role: RoleName,
    disputeId: string,
    query: OrderQueryDto = {},
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      select: { buyerId: true, sellerId: true },
    });
    if (!dispute) throw new NotFoundException("Không tìm thấy tranh chấp.");
    await this.assertCanView(userId, role, dispute);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { disputeId };
    const [comments, total] = await Promise.all([
      this.prisma.disputeComment.findMany({
        where,
        include: {
          author: {
            select: { id: true, email: true, fullName: true, username: true },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.disputeComment.count({ where }),
    ]);
    const audience = role === RoleName.admin ? "admin" : role === RoleName.seller ? "seller" : "buyer";
    return this.paginate(
      comments.map((comment) => this.serializeComment(comment, audience)),
      total,
      page,
      limit,
    );
  }

  async streamAttachment(
    userId: string,
    role: RoleName,
    disputeId: string,
    attachmentId: string,
  ): Promise<{
    stream: PrivateFileStream["stream"];
    originalName: string;
    mimeType: string;
    size: number;
  }> {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      include: this.include(false),
    });
    if (!dispute) throw new NotFoundException("Không tìm thấy tranh chấp.");
    await this.assertCanView(userId, role, dispute);

    const comments = await this.prisma.disputeComment.findMany({
      where: { disputeId },
      select: { attachments: true },
    });
    const attachment = comments
      .flatMap((comment: any) =>
        normalizeDisputeAttachmentMetadata(comment.attachments),
      )
      .find(
        (item) =>
          item.id === attachmentId &&
          isDisputeStorageKeyForDispute(item.storageKey, disputeId),
      );
    if (!attachment)
      throw new NotFoundException("Không tìm thấy tệp đính kèm tranh chấp.");
    if (!this.storageService) {
      throw new InternalServerErrorException(
        "Kho lưu trữ tệp đính kèm tranh chấp chưa sẵn sàng.",
      );
    }

    const stored = await this.storageService.streamDisputeAttachment(
      attachment.storageKey,
    );
    return {
      stream: stored.stream,
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      size: stored.contentLength ?? attachment.size,
    };
  }

  async addComment(
    userId: string,
    role: RoleName,
    id: string,
    dto: CreateDisputeCommentDto,
    files: readonly StorageUploadFile[] = [],
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!dispute) throw new NotFoundException("Không tìm thấy tranh chấp.");
    await this.assertCanView(userId, role, dispute);
    if (!dto.message.trim()) {
      throw new BadRequestException("Nội dung phản hồi không được để trống.");
    }
    if (
      dispute.status === DisputeStatus.resolved ||
      dispute.status === DisputeStatus.rejected
    ) {
      throw new BadRequestException(
        "Tranh chấp đã đóng, không thể gửi phản hồi mới.",
      );
    }

    validateDisputeAttachmentFiles(
      files,
      resolveDisputeAttachmentLimits(this.configService),
    );
    const authorRole = await this.authorRole(userId, role, dispute);
    const uploadedObjects: Array<{ key: string }> = [];
    const attachmentMetadata: DisputeAttachmentMetadata[] = [];

    try {
      const storageService = this.storageService;
      if (files.length > 0) {
        if (!storageService || !this.attachmentCleanupService) {
          throw new InternalServerErrorException(
            "Kho lưu trữ tệp đính kèm tranh chấp chưa sẵn sàng.",
          );
        }
        for (const file of files) {
          const stored = await storageService.uploadDisputeAttachment(file, id);
          uploadedObjects.push({ key: stored.key });
          attachmentMetadata.push(createDisputeAttachmentMetadata(stored));
        }
      }

      const comment = await this.prisma.disputeComment.create({
        data: {
          disputeId: id,
          authorId: userId,
          authorRole,
          message: dto.message,
          ...(attachmentMetadata.length > 0
            ? { attachments: attachmentMetadata as Prisma.InputJsonValue }
            : {}),
        },
      });
      if (attachmentMetadata.length === 0) return comment;
      return {
        ...comment,
        attachments: toPublicDisputeAttachmentMetadata(comment.attachments),
      };
    } catch (error) {
      await this.cleanupUploadedAttachments(
        uploadedObjects,
        "add_dispute_comment",
      );
      throw error;
    }
  }

  private async cleanupUploadedAttachments(
    uploaded: readonly { key: string }[],
    operation: string,
  ) {
    try {
      await this.attachmentCleanupService?.cleanupUploadedAttachments(
        uploaded,
        operation,
      );
    } catch (cleanupError) {
      this.logger.error(
        JSON.stringify({
          event: "dispute_attachment_cleanup_failed",
          operation,
          attachmentCount: uploaded.length,
          reason:
            cleanupError instanceof Error
              ? cleanupError.message
              : "unknown error",
        }),
      );
    }
  }

  async updateAdmin(actorId: string, id: string, dto: UpdateDisputeDto) {
    return this.updateAdminTransactional(actorId, id, dto);
  }

  private async updateAdminTransactional(
    actorId: string,
    id: string,
    dto: UpdateDisputeDto,
  ) {
    const events = await this.prisma.$transaction(async (tx) => {
      const reference = await tx.dispute.findUnique({
        where: { id },
        select: { orderItemId: true },
      });
      if (!reference) throw new NotFoundException("Không tìm thấy tranh chấp.");
      await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${reference.orderItemId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM disputes WHERE id = ${id} FOR UPDATE`;
      const current = await tx.dispute.findUniqueOrThrow({
        where: { id },
        include: { refund: { select: { status: true } } },
      });
      const terminal =
        current.status === DisputeStatus.resolved ||
        current.status === DisputeStatus.rejected;
      if (terminal) {
        if (dto.status !== current.status) {
          throw new BadRequestException("Tranh chấp đã được đóng.");
        }
        return [];
      }

      if (dto.status === DisputeStatus.in_review) {
        if (current.status !== DisputeStatus.open) {
          throw new BadRequestException("Trạng thái tranh chấp không hợp lệ.");
        }
      } else if (dto.status === DisputeStatus.rejected) {
        const outcome = dto.outcome ?? DisputeResolutionOutcome.SELLER_WON;
        if (outcome !== DisputeResolutionOutcome.SELLER_WON) {
          throw new BadRequestException("Tranh chấp bị từ chối phải ghi nhận người bán thắng.");
        }
        if (current.refund && current.refund.status !== RefundStatus.REJECTED) {
          throw new BadRequestException(
            "Hãy từ chối yêu cầu hoàn tiền liên kết trước khi ghi nhận người bán thắng.",
          );
        }
        await this.walletService.restoreSaleTransactionAfterDisputeResolution(
          tx,
          { id, orderItemId: current.orderItemId },
        );
      } else if (dto.status === DisputeStatus.resolved) {
        if (dto.outcome !== DisputeResolutionOutcome.BUYER_WON) {
          throw new BadRequestException(
            "Người mua thắng phải có outcome=BUYER_WON và khoản hoàn tiền đã hoàn tất.",
          );
        }
        if (current.refund?.status !== RefundStatus.COMPLETED) {
          throw new BadRequestException("Yêu cầu hoàn tiền liên kết phải hoàn tất trước.");
        }
      } else {
        throw new BadRequestException("Trạng thái tranh chấp không hợp lệ.");
      }

      const terminalUpdate =
        dto.status === DisputeStatus.resolved ||
        dto.status === DisputeStatus.rejected;
      await tx.dispute.update({
        where: { id },
        data: {
          status: dto.status,
          adminNote: dto.adminNote,
          resolution:
            dto.resolution?.trim() ||
            (dto.status === DisputeStatus.rejected
              ? "Người bán thắng tranh chấp; tiền được giải phóng theo thời hạn giữ tiền."
              : dto.status === DisputeStatus.resolved
                ? "Người mua thắng tranh chấp; khoản hoàn tiền đã hoàn tất."
                : undefined),
          resolvedById: terminalUpdate ? actorId : undefined,
          resolvedAt: terminalUpdate ? new Date() : undefined,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: `admin.dispute.${dto.status}`,
          entityType: "dispute",
          entityId: id,
          metadata: {
            ...(dto as any),
            outcome:
              dto.outcome ??
              (dto.status === DisputeStatus.rejected
                ? DisputeResolutionOutcome.SELLER_WON
                : undefined),
          },
        },
      });
      return terminalUpdate
        ? ((await this.userNotificationService?.notifyDisputeResolved(id, tx)) ?? [])
        : [];
    });
    this.userNotificationService?.emitRealtime(events);
    return this.get(actorId, RoleName.admin, id);
  }

  private include(withComments = false) {
    return {
      order: {
        select: { id: true, orderNumber: true, status: true, paidAt: true },
      },
      orderItem: {
        select: {
          id: true,
          productTitle: true,
          productSlug: true,
          totalPrice: true,
        },
      },
      product: { select: { id: true, title: true, slug: true } },
      buyer: {
        select: { id: true, email: true, fullName: true, username: true },
      },
      seller: {
        select: { id: true, shopName: true, slug: true, userId: true },
      },
      resolvedBy: { select: { id: true, email: true, fullName: true } },
      comments: withComments
        ? {
            include: {
              author: {
                select: {
                  id: true,
                  email: true,
                  fullName: true,
                  username: true,
                },
              },
            },
            orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
            take: DisputesService.COMMENT_PREVIEW_LIMIT,
          }
        : false,
    };
  }

  private async assertCanView(userId: string, role: RoleName, dispute: any) {
    if (role === RoleName.admin || dispute.buyerId === userId) return;
    if (role === RoleName.seller) {
      const seller = await this.requireSeller(userId);
      if (seller.id === dispute.sellerId) {
        await this.sellerApprovalService.assertApproved(userId, role);
        return;
      }
    }
    throw new ForbiddenException("Bạn không có quyền xem tranh chấp này.");
  }

  private async authorRole(userId: string, role: RoleName, dispute: any) {
    if (role === RoleName.admin) return DisputeAuthorRole.admin;
    if (dispute.buyerId === userId) return DisputeAuthorRole.buyer;
    if (role === RoleName.seller) {
      const seller = await this.requireSeller(userId);
      if (seller.id === dispute.sellerId) {
        await this.sellerApprovalService.assertApproved(userId, role);
        return DisputeAuthorRole.seller;
      }
    }
    throw new ForbiddenException("Bạn không có quyền phản hồi tranh chấp này.");
  }

  private async requireSeller(userId: string) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!seller) throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
    return seller;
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

  private serializeComment(comment: any, audience: 'buyer' | 'seller' | 'admin') {
    const buyerSafe = audience === 'buyer';
    return buyerSafe
        ? {
            id: comment.id,
            message: comment.message,
            authorRole: comment.authorRole,
            senderRole: comment.authorRole,
            senderName:
              comment.author?.fullName ??
              comment.author?.username ??
              comment.author?.email?.split('@')[0] ??
              null,
            createdAt: comment.createdAt,
            attachments: toPublicDisputeAttachmentMetadata(comment.attachments),
          }
        : {
            ...comment,
            attachments: toPublicDisputeAttachmentMetadata(comment.attachments),
            senderRole: comment.authorRole,
            senderName:
              comment.author?.fullName ??
              comment.author?.username ??
              comment.author?.email?.split('@')[0] ??
              null,
          };
  }

  private serialize(
    dispute: any,
    audience: 'buyer' | 'seller' | 'admin' = 'admin',
    commentsTotal?: number,
  ) {
    const buyerSafe = audience === 'buyer';
    const comments = dispute.comments?.map((comment: any) =>
      this.serializeComment(comment, audience),
    );
    const payload = {
      ...(buyerSafe
        ? {
            id: dispute.id,
            orderId: dispute.orderId,
            orderItemId: dispute.orderItemId,
            reason: dispute.reason,
            description: dispute.description,
            status: dispute.status,
            createdAt: dispute.createdAt,
            resolvedAt: dispute.resolvedAt,
            order: dispute.order
              ? {
                  id: dispute.order.id,
                  orderNumber: dispute.order.orderNumber,
                  status: dispute.order.status,
                  paidAt: dispute.order.paidAt,
                }
              : null,
            product: dispute.product
              ? {
                  id: dispute.product.id,
                  title: dispute.product.title,
                  slug: dispute.product.slug,
                }
              : null,
            seller: dispute.seller
              ? {
                  id: dispute.seller.id,
                  shopName: dispute.seller.shopName,
                  slug: dispute.seller.slug,
                }
              : null,
          }
        : dispute),
      outcome:
        dispute.status === DisputeStatus.rejected
          ? DisputeResolutionOutcome.SELLER_WON
          : dispute.status === DisputeStatus.resolved
            ? DisputeResolutionOutcome.BUYER_WON
            : null,
      orderItem: dispute.orderItem
        ? {
            ...dispute.orderItem,
            totalPrice: Number(dispute.orderItem.totalPrice),
          }
        : null,
      comments,
      ...(commentsTotal === undefined ? {} : { commentsTotal }),
    };
    if (buyerSafe) {
      payload.orderItem = dispute.orderItem
        ? {
            id: dispute.orderItem.id,
            productTitle: dispute.orderItem.productTitle,
            productSlug: dispute.orderItem.productSlug,
            totalPrice: Number(dispute.orderItem.totalPrice),
          }
        : null;
    }
    return payload;
  }
}
