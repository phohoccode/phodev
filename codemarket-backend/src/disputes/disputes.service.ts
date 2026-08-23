import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DisputeAuthorRole, DisputeStatus, OrderStatus, RefundStatus, RoleName } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminNotificationService } from '../notifications/admin-notification.service';
import { SellerApprovalService } from '../seller/seller-approval.service';
import { WalletService } from '../wallet/wallet.service';
import { CreateDisputeCommentDto } from './dto/create-dispute-comment.dto';
import { CreateDisputeDto } from './dto/create-dispute.dto';
import { DisputeQueryDto } from './dto/dispute-query.dto';
import { UpdateDisputeDto } from './dto/update-dispute.dto';
import { toPublicDisputeAttachmentMetadata } from './attachments/dispute-attachment.metadata';

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adminNotificationService: AdminNotificationService,
    private readonly sellerApprovalService: SellerApprovalService,
    private readonly walletService: WalletService,
  ) {}

  async create(buyerId: string, dto: CreateDisputeDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, userId: buyerId, status: OrderStatus.paid, deletedAt: null },
      include: { items: { where: { id: dto.orderItemId } } },
    });
    if (!order) throw new BadRequestException('Chỉ đơn hàng đã thanh toán mới có thể tạo tranh chấp.');
    const item = order.items[0];
    if (!item) throw new NotFoundException('Không tìm thấy sản phẩm trong đơn hàng.');

    const existing = await this.prisma.dispute.findUnique({
      where: { orderItemId_buyerId: { orderItemId: item.id, buyerId } },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Bạn đã tạo tranh chấp cho sản phẩm này.');

    const disputeId = await this.prisma.$transaction(async (tx) => {
      await this.walletService.holdSaleTransactionForDispute(tx, item.id);
      const created = await tx.dispute.create({
        data: {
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
            },
          },
        },
      });
      await this.adminNotificationService.disputeOpened(created.id, {
        prisma: tx,
        required: true,
      });
      return created.id;
    });

    const dispute = await this.prisma.dispute.findUniqueOrThrow({
      where: { id: disputeId },
      include: this.include(),
    });

    return this.serialize(dispute);
  }

  async listForUser(userId: string, role: RoleName, scope: 'buyer' | 'seller' | 'admin', query: DisputeQueryDto) {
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

    if (scope === 'buyer') where.buyerId = userId;
    if (scope === 'seller') where.sellerId = (await this.requireSeller(userId)).id;
    if (scope === 'admin' && role !== RoleName.admin) throw new ForbiddenException('Admin only');

    const [items, total] = await Promise.all([
      this.prisma.dispute.findMany({ where, include: this.include(), orderBy: { createdAt: 'desc' }, skip, take: limit }),
      this.prisma.dispute.count({ where }),
    ]);

    return this.paginate(items.map((item) => this.serialize(item)), total, page, limit);
  }

  async get(userId: string, role: RoleName, id: string) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
      include: this.include(true),
    });
    if (!dispute) throw new NotFoundException('Không tìm thấy tranh chấp.');
    await this.assertCanView(userId, role, dispute);
    return this.serialize(dispute);
  }

  async addComment(userId: string, role: RoleName, id: string, dto: CreateDisputeCommentDto) {
    const dispute = await this.prisma.dispute.findUnique({ where: { id }, include: this.include() });
    if (!dispute) throw new NotFoundException('Không tìm thấy tranh chấp.');
    await this.assertCanView(userId, role, dispute);
    if (!dto.message.trim()) {
      throw new BadRequestException('Nội dung phản hồi không được để trống.');
    }
    if (
      dispute.status === DisputeStatus.resolved ||
      dispute.status === DisputeStatus.rejected
    ) {
      throw new BadRequestException('Tranh chấp đã đóng, không thể gửi phản hồi mới.');
    }

    const comment = await this.prisma.disputeComment.create({
      data: {
        disputeId: id,
        authorId: userId,
        authorRole: await this.authorRole(userId, role, dispute),
        message: dto.message,
      },
    });
    return comment;
  }

  async updateAdmin(actorId: string, id: string, dto: UpdateDisputeDto) {
    const current = await this.prisma.dispute.findUnique({
      where: { id },
      include: { refund: { select: { status: true } } },
    });
    if (!current) throw new NotFoundException('Không tìm thấy tranh chấp.');
    if (
      current.refund &&
      current.refund.status !== RefundStatus.COMPLETED &&
      (dto.status === DisputeStatus.resolved ||
        dto.status === DisputeStatus.rejected)
    ) {
      throw new BadRequestException(
        'Không thể đóng tranh chấp khi quy trình hoàn tiền chưa hoàn tất.',
      );
    }
    const dispute = await this.prisma.dispute.update({
      where: { id },
      data: {
        status: dto.status,
        adminNote: dto.adminNote,
        resolution: dto.resolution,
        resolvedById:
          dto.status === DisputeStatus.resolved || dto.status === DisputeStatus.rejected
            ? actorId
            : undefined,
        resolvedAt:
          dto.status === DisputeStatus.resolved || dto.status === DisputeStatus.rejected
            ? new Date()
            : undefined,
      },
      include: this.include(true),
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: `admin.dispute.${dto.status}`,
        entityType: 'dispute',
        entityId: id,
        metadata: dto as any,
      },
    });
    return this.serialize(dispute);
  }

  private include(withComments = false) {
    return {
      order: { select: { id: true, orderNumber: true, status: true, paidAt: true } },
      orderItem: { select: { id: true, productTitle: true, productSlug: true, totalPrice: true } },
      product: { select: { id: true, title: true, slug: true } },
      buyer: { select: { id: true, email: true, fullName: true, username: true } },
      seller: { select: { id: true, shopName: true, slug: true, userId: true } },
      resolvedBy: { select: { id: true, email: true, fullName: true } },
      comments: withComments
        ? {
            include: { author: { select: { id: true, email: true, fullName: true, username: true } } },
            orderBy: { createdAt: 'asc' as const },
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
    throw new ForbiddenException('Bạn không có quyền xem tranh chấp này.');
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
    throw new ForbiddenException('Bạn không có quyền phản hồi tranh chấp này.');
  }

  private async requireSeller(userId: string) {
    const seller = await this.prisma.sellerProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!seller) throw new NotFoundException('Seller profile not found');
    return seller;
  }

  private paginate(items: unknown[], total: number, page: number, limit: number) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return { items, total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
  }

  private serialize(dispute: any) {
    return {
      ...dispute,
      orderItem: dispute.orderItem
        ? { ...dispute.orderItem, totalPrice: Number(dispute.orderItem.totalPrice) }
        : null,
      comments: dispute.comments?.map((comment: any) => ({
        ...comment,
        attachments: toPublicDisputeAttachmentMetadata(comment.attachments),
        senderRole: comment.authorRole,
        senderName:
          comment.author?.fullName ??
          comment.author?.username ??
          comment.author?.email?.split('@')[0] ??
          null,
      })),
    };
  }
}
