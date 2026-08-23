import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  DisputeStatus,
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundSource,
  RefundStatus,
  RefundWalletStatus,
  SellerTransactionStatus,
  SellerTransactionType,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { WalletService } from "../wallet/wallet.service";
import { CompleteRefundDto } from "./dto/complete-refund.dto";
import { CreateRefundRequestDto } from "./dto/create-refund-request.dto";
import { RefundQueryDto } from "./dto/refund-query.dto";
import { ReviewRefundDto } from "./dto/review-refund.dto";

const ACTIVE_REFUND_STATUSES: RefundStatus[] = [
  RefundStatus.REQUESTED,
  RefundStatus.APPROVED,
  RefundStatus.FAILED,
];

@Injectable()
export class RefundsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
  ) {}

  async request(buyerId: string, dto: CreateRefundRequestDto) {
    const existing = await this.prisma.refund.findUnique({
      where: { orderItemId: dto.orderItemId },
      include: this.include(),
    });
    if (existing) {
      if (existing.buyerId !== buyerId) {
        throw new ForbiddenException("Bạn không có quyền yêu cầu hoàn tiền.");
      }
      return this.serialize(existing);
    }

    const snapshot = await this.prisma.order.findFirst({
      where: {
        id: dto.orderId,
        userId: buyerId,
        status: OrderStatus.paid,
        deletedAt: null,
      },
      include: {
        items: { where: { id: dto.orderItemId } },
        payments: {
          where: { status: PaymentStatus.success },
          orderBy: { paidAt: "desc" },
          take: 1,
        },
      },
    });
    if (!snapshot) {
      throw new BadRequestException(
        "Chỉ sản phẩm trong đơn hàng đã thanh toán mới có thể yêu cầu hoàn tiền.",
      );
    }
    const item = snapshot.items[0];
    const payment = snapshot.payments[0];
    if (!item || !payment) {
      throw new BadRequestException("Dữ liệu thanh toán không đầy đủ.");
    }

    const dispute = dto.disputeId
      ? await this.prisma.dispute.findFirst({
          where: {
            id: dto.disputeId,
            buyerId,
            orderId: snapshot.id,
            orderItemId: item.id,
            status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
          },
          select: { id: true },
        })
      : await this.prisma.dispute.findFirst({
          where: {
            buyerId,
            orderItemId: item.id,
            status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
          },
          select: { id: true },
        });
    if (dto.disputeId && !dispute) {
      throw new BadRequestException("Tranh chấp không còn hợp lệ.");
    }

    try {
      const refund = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${item.id} FOR UPDATE`;
        const duplicateRows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM refunds WHERE order_item_id = ${item.id} LIMIT 1 FOR UPDATE
        `;
        if (duplicateRows[0]) {
          return tx.refund.findUniqueOrThrow({
            where: { id: duplicateRows[0].id },
            include: this.include(),
          });
        }

        const currentOrder = await tx.order.findFirst({
          where: {
            id: snapshot.id,
            userId: buyerId,
            status: OrderStatus.paid,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!currentOrder) {
          throw new BadRequestException(
            "Đơn hàng không còn đủ điều kiện hoàn tiền.",
          );
        }

        const hold = await this.walletService.holdSaleTransactionForRefund(
          tx,
          item.id,
        );
        const created = await tx.refund.create({
          data: {
            idempotencyKey: `refund:item:${item.id}`,
            orderId: snapshot.id,
            orderItemId: item.id,
            paymentId: payment.id,
            buyerId,
            sellerId: item.sellerId,
            disputeId: dispute?.id,
            sourceTransactionId: hold.sourceTransactionId,
            amount: item.totalPrice,
            sellerAmount: hold.sellerAmount,
            platformFee: hold.platformFee,
            reason: dto.reason.trim(),
            source: dispute
              ? RefundSource.DISPUTE
              : RefundSource.BUYER_REQUEST,
            walletStatus: hold.walletStatus,
            sellerStatusBeforeHold: hold.previousStatus,
            sellerReleasedAtBeforeHold: hold.previousReleasedAt,
            providerStatus: "awaiting_admin_review",
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: buyerId,
            action: "refund.requested",
            entityType: "refund",
            entityId: created.id,
            metadata: this.auditMetadata(created),
          },
        });
        return tx.refund.findUniqueOrThrow({
          where: { id: created.id },
          include: this.include(),
        });
      });
      return this.serialize(refund);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const concurrent = await this.prisma.refund.findUnique({
          where: { orderItemId: item.id },
          include: this.include(),
        });
        if (concurrent && concurrent.buyerId === buyerId) {
          return this.serialize(concurrent);
        }
      }
      throw error;
    }
  }

  async listMine(buyerId: string, query: RefundQueryDto) {
    return this.list({ buyerId }, query);
  }

  async getMine(buyerId: string, id: string) {
    const refund = await this.prisma.refund.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!refund) throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (refund.buyerId !== buyerId) {
      throw new ForbiddenException("Bạn không có quyền xem yêu cầu này.");
    }
    return this.serialize(refund);
  }

  listAdmin(query: RefundQueryDto) {
    return this.list({}, query);
  }

  async getAdmin(id: string) {
    const refund = await this.prisma.refund.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!refund) throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    return this.serialize(refund);
  }

  async approve(actorId: string, id: string, dto: ReviewRefundDto) {
    const current = await this.prisma.refund.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (current.status === RefundStatus.APPROVED) return this.getAdmin(id);
    if (current.status !== RefundStatus.REQUESTED) {
      throw new BadRequestException(
        "Chỉ yêu cầu đang chờ mới có thể được chấp thuận.",
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.refund.updateMany({
        where: { id, status: RefundStatus.REQUESTED },
        data: {
          status: RefundStatus.APPROVED,
          provider: "manual",
          providerStatus: "manual_refund_required",
          adminNote: dto.adminNote?.trim() || null,
          reviewedAt: new Date(),
          processedById: actorId,
          failureReason: null,
        },
      });
      if (updated.count !== 1) {
        throw new BadRequestException("Yêu cầu hoàn tiền đã được xử lý.");
      }
      await tx.auditLog.create({
        data: {
          actorId,
          action: "refund.approved",
          entityType: "refund",
          entityId: id,
          metadata: { provider: "manual" },
        },
      });
    });
    return this.getAdmin(id);
  }

  async reject(actorId: string, id: string, dto: ReviewRefundDto) {
    const current = await this.prisma.refund.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (current.status === RefundStatus.REJECTED) return this.getAdmin(id);
    if (current.source === RefundSource.LATE_PAYMENT) {
      throw new BadRequestException(
        "Khoản tiền nhận sau khi hủy đơn bắt buộc phải được đối soát hoàn tiền.",
      );
    }
    if (!ACTIVE_REFUND_STATUSES.includes(current.status)) {
      throw new BadRequestException("Yêu cầu hoàn tiền không thể bị từ chối.");
    }

    await this.prisma.$transaction(async (tx) => {
      await this.lockRefund(tx, id);
      const refund = await tx.refund.findUniqueOrThrow({ where: { id } });
      if (refund.status === RefundStatus.REJECTED) return;
      if (!ACTIVE_REFUND_STATUSES.includes(refund.status)) {
        throw new BadRequestException("Yêu cầu hoàn tiền đã được xử lý.");
      }
      const restored =
        await this.walletService.restoreSaleTransactionAfterRefundRejection(
          tx,
          refund,
        );
      await tx.refund.update({
        where: { id },
        data: {
          status: RefundStatus.REJECTED,
          walletStatus: restored
            ? RefundWalletStatus.RELEASED
            : refund.walletStatus,
          providerStatus: "rejected",
          adminNote: dto.adminNote?.trim() || null,
          reviewedAt: new Date(),
          rejectedAt: new Date(),
          processedById: actorId,
          failureReason: null,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "refund.rejected",
          entityType: "refund",
          entityId: id,
          metadata: { sellerFundsRestored: restored },
        },
      });
    });
    return this.getAdmin(id);
  }

  async completeManual(actorId: string, id: string, dto: CompleteRefundDto) {
    const reference = dto.providerReference.trim();
    const current = await this.prisma.refund.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (current.status === RefundStatus.COMPLETED) return this.getAdmin(id);
    if (
      current.status !== RefundStatus.APPROVED &&
      current.status !== RefundStatus.FAILED
    ) {
      throw new BadRequestException(
        "Yêu cầu phải được chấp thuận trước khi xác nhận hoàn tiền.",
      );
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lockRefund(tx, id);
        const refund = await tx.refund.findUniqueOrThrow({ where: { id } });
        if (refund.status === RefundStatus.COMPLETED) return;
        if (
          refund.status !== RefundStatus.APPROVED &&
          refund.status !== RefundStatus.FAILED
        ) {
          throw new BadRequestException("Yêu cầu hoàn tiền đã đổi trạng thái.");
        }
        const payment = await tx.payment.findUnique({
          where: { id: refund.paymentId },
          select: { status: true },
        });
        if (payment?.status !== PaymentStatus.success) {
          throw new BadRequestException(
            "Không thể hoàn một giao dịch chưa được xác nhận thanh toán.",
          );
        }

        const ledger = await this.walletService.reverseSaleTransactionForRefund(
          tx,
          refund,
        );
        const completedAt = new Date();
        await tx.refund.update({
          where: { id },
          data: {
            status: RefundStatus.COMPLETED,
            walletStatus: RefundWalletStatus.REVERSED,
            ledgerTransactionId: ledger.id,
            provider: "manual",
            providerRefundId: reference,
            providerStatus: "completed",
            adminNote: dto.adminNote?.trim() || refund.adminNote,
            processedById: actorId,
            reviewedAt: refund.reviewedAt ?? completedAt,
            completedAt,
            failureReason: null,
          },
        });

        const [orderItemCount, completedRefundCount] = await Promise.all([
          tx.orderItem.count({ where: { orderId: refund.orderId } }),
          tx.refund.count({
            where: { orderId: refund.orderId, status: RefundStatus.COMPLETED },
          }),
        ]);
        if (orderItemCount > 0 && completedRefundCount === orderItemCount) {
          await tx.order.updateMany({
            where: { id: refund.orderId, status: OrderStatus.paid },
            data: { status: OrderStatus.refunded },
          });
        }

        if (refund.disputeId) {
          await tx.dispute.updateMany({
            where: {
              id: refund.disputeId,
              status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
            },
            data: {
              status: DisputeStatus.resolved,
              resolution: "Đã hoàn tiền cho người mua.",
              resolvedById: actorId,
              resolvedAt: completedAt,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorId,
            action: "refund.completed",
            entityType: "refund",
            entityId: id,
            metadata: {
              ...this.auditMetadata(refund),
              ledgerTransactionId: ledger.id,
              provider: "manual",
              providerReference: reference,
            },
          },
        });
      });
    } catch (error) {
      await this.markFailed(id, actorId, error);
      throw error;
    }
    return this.getAdmin(id);
  }

  async createLatePaymentRefunds(tx: any, order: any, paymentId: string) {
    const createdIds: string[] = [];
    for (const item of order.items) {
      const existing = await tx.refund.findUnique({
        where: { orderItemId: item.id },
        select: { id: true },
      });
      if (existing) {
        createdIds.push(existing.id);
        continue;
      }
      const refund = await tx.refund.create({
        data: {
          idempotencyKey: `refund:item:${item.id}`,
          orderId: order.id,
          orderItemId: item.id,
          paymentId,
          buyerId: order.userId,
          sellerId: item.sellerId,
          amount: item.totalPrice,
          reason: "Thanh toán được xác nhận sau khi đơn hàng đã bị hủy.",
          status: RefundStatus.APPROVED,
          source: RefundSource.LATE_PAYMENT,
          walletStatus: RefundWalletStatus.HELD,
          sellerStatusBeforeHold: SellerTransactionStatus.pending,
          provider: "manual",
          providerStatus: "manual_refund_required",
          reviewedAt: new Date(),
          metadata: { latePayment: true },
        },
      });
      await tx.auditLog.create({
        data: {
          action: "refund.late_payment_required",
          entityType: "refund",
          entityId: refund.id,
          metadata: this.auditMetadata(refund),
        },
      });
      createdIds.push(refund.id);
    }
    return createdIds;
  }

  async attachLatePaymentSellerTransactions(tx: any, orderId: string) {
    const refunds = await tx.refund.findMany({
      where: { orderId, source: RefundSource.LATE_PAYMENT },
    });
    for (const refund of refunds) {
      if (refund.sourceTransactionId) continue;
      const transaction = await tx.sellerTransaction.findUnique({
        where: {
          orderItemId_sellerId_type: {
            orderItemId: refund.orderItemId,
            sellerId: refund.sellerId,
            type: SellerTransactionType.sale,
          },
        },
      });
      if (!transaction) continue;
      await tx.refund.update({
        where: { id: refund.id },
        data: {
          sourceTransactionId: transaction.id,
          sellerAmount: transaction.netAmount,
          platformFee: transaction.platformFee,
        },
      });
    }
  }

  private async list(where: Record<string, unknown>, query: RefundQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const finalWhere = {
      ...where,
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.refund.findMany({
        where: finalWhere,
        include: this.include(),
        orderBy: { requestedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.refund.count({ where: finalWhere }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items: items.map((item) => this.serialize(item)),
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  private include() {
    return {
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          total: true,
          paidAt: true,
        },
      },
      orderItem: {
        select: {
          id: true,
          productId: true,
          productTitle: true,
          productSlug: true,
          unitPrice: true,
          totalPrice: true,
          discountAmount: true,
          couponCode: true,
        },
      },
      payment: {
        select: {
          id: true,
          method: true,
          provider: true,
          status: true,
          amount: true,
          transactionId: true,
          providerTransactionId: true,
          paidAt: true,
        },
      },
      buyer: { select: { id: true, email: true, fullName: true } },
      seller: { select: { id: true, shopName: true, slug: true } },
      dispute: { select: { id: true, status: true, reason: true } },
      sourceTransaction: {
        select: {
          id: true,
          status: true,
          grossAmount: true,
          platformFee: true,
          netAmount: true,
          availableAt: true,
          releasedAt: true,
        },
      },
      processedBy: { select: { id: true, email: true, fullName: true } },
    };
  }

  private serialize(refund: any) {
    return {
      ...refund,
      amount: Number(refund.amount),
      sellerAmount: Number(refund.sellerAmount),
      platformFee: Number(refund.platformFee),
      order: refund.order
        ? { ...refund.order, total: Number(refund.order.total) }
        : null,
      orderItem: refund.orderItem
        ? {
            ...refund.orderItem,
            unitPrice: Number(refund.orderItem.unitPrice),
            totalPrice: Number(refund.orderItem.totalPrice),
            discountAmount: Number(refund.orderItem.discountAmount),
          }
        : null,
      payment: refund.payment
        ? { ...refund.payment, amount: Number(refund.payment.amount) }
        : null,
      sourceTransaction: refund.sourceTransaction
        ? {
            ...refund.sourceTransaction,
            grossAmount: Number(refund.sourceTransaction.grossAmount),
            platformFee: Number(refund.sourceTransaction.platformFee),
            netAmount: Number(refund.sourceTransaction.netAmount),
          }
        : null,
    };
  }

  private async markFailed(id: string, actorId: string, error: unknown) {
    const reason =
      error instanceof Error
        ? error.message.slice(0, 2000)
        : "Không thể hoàn tất đối soát tài chính.";
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.refund.updateMany({
        where: {
          id,
          status: { in: [RefundStatus.APPROVED, RefundStatus.FAILED] },
        },
        data: {
          status: RefundStatus.FAILED,
          providerStatus: "failed",
          failureReason: reason,
          processedById: actorId,
        },
      });
      if (updated.count > 0) {
        await tx.auditLog.create({
          data: {
            actorId,
            action: "refund.failed",
            entityType: "refund",
            entityId: id,
            metadata: { reason },
          },
        });
      }
    });
  }

  private auditMetadata(refund: any) {
    return {
      refundId: refund.id,
      orderId: refund.orderId,
      orderItemId: refund.orderItemId,
      paymentId: refund.paymentId,
      buyerId: refund.buyerId,
      sellerId: refund.sellerId,
      amount: Number(refund.amount),
      sellerAmount: Number(refund.sellerAmount ?? 0),
      platformFee: Number(refund.platformFee ?? 0),
      source: refund.source,
    };
  }

  private lockRefund(tx: any, id: string) {
    return tx.$queryRaw`SELECT id FROM refunds WHERE id = ${id} FOR UPDATE`;
  }

  private isUniqueConstraintError(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    );
  }
}
