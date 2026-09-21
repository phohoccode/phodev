import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  DisputeStatus,
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundMethod,
  RefundSource,
  RefundStatus,
  RefundWalletStatus,
  SellerTransactionStatus,
  SellerTransactionType,
  UserNotificationType,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { findBankByCode } from "../wallet/banks";
import { WalletService } from "../wallet/wallet.service";
import { CompleteRefundDto } from "./dto/complete-refund.dto";
import { CreateRefundRequestDto } from "./dto/create-refund-request.dto";
import { RefundQueryDto } from "./dto/refund-query.dto";
import {
  RefundDestinationDto,
  UpdateRefundDestinationDto,
} from "./dto/refund-destination.dto";
import { ReviewRefundDto } from "./dto/review-refund.dto";
import { UserNotificationService } from "../notifications/user-notification.service";
import type { RealtimeNotification } from "../notifications/user-notification-realtime.service";

const ACTIVE_REFUND_STATUSES: RefundStatus[] = [
  RefundStatus.REQUESTED,
  RefundStatus.APPROVED,
  RefundStatus.FAILED,
];
const REFUND_FINANCIAL_TRANSACTION_OPTIONS = { timeout: 10_000 } as const;

@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
    @Optional()
    private readonly userNotificationService?: UserNotificationService,
  ) {}

  async request(buyerId: string, dto: CreateRefundRequestDto) {
    const requestStartedAt = Date.now();
    const existing = await this.prisma.refund.findUnique({
      where: { orderItemId: dto.orderItemId },
      include: this.include(),
    });
    if (existing) {
      if (existing.buyerId !== buyerId) {
        throw new ForbiddenException("Bạn không có quyền yêu cầu hoàn tiền.");
      }
      this.throwRefundAlreadyExists();
    }
    const destination = this.normalizeDestination(dto);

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
          orderBy: [{ paidAt: "desc" }, { id: "desc" }],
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

    const transactionStartedAt = Date.now();
    const transactionStages: Record<string, number> = {};
    try {
      const refundId = await this.prisma.$transaction(async (tx) => {
        let stageStartedAt = Date.now();
        await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${item.id} FOR UPDATE`;
        const duplicateRows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM refunds WHERE order_item_id = ${item.id} LIMIT 1 FOR UPDATE
        `;
        transactionStages.lockAndDuplicateMs = Date.now() - stageStartedAt;
        if (duplicateRows[0]) {
          this.throwRefundAlreadyExists();
        }

        stageStartedAt = Date.now();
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
        transactionStages.orderRecheckMs = Date.now() - stageStartedAt;

        stageStartedAt = Date.now();
        const hold = await this.walletService.holdSaleTransactionForRefund(
          tx,
          item.id,
          { orderItemLocked: true },
        );
        transactionStages.walletHoldMs = Date.now() - stageStartedAt;
        stageStartedAt = Date.now();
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
            source: dispute ? RefundSource.DISPUTE : RefundSource.BUYER_REQUEST,
            walletStatus: hold.walletStatus,
            sellerStatusBeforeHold: hold.previousStatus,
            sellerReleasedAtBeforeHold: hold.previousReleasedAt,
            providerStatus: "awaiting_admin_review",
            ...destination,
          },
        });
        transactionStages.refundCreateMs = Date.now() - stageStartedAt;
        stageStartedAt = Date.now();
        await tx.auditLog.create({
          data: {
            actorId: buyerId,
            action: "refund.requested",
            entityType: "refund",
            entityId: created.id,
            metadata: this.auditMetadata(created),
          },
        });
        transactionStages.auditCreateMs = Date.now() - stageStartedAt;
        return created.id;
      }, REFUND_FINANCIAL_TRANSACTION_OPTIONS);
      const transactionDurationMs = Date.now() - transactionStartedAt;
      const responseQueryStartedAt = Date.now();
      const refund = await this.prisma.refund.findUniqueOrThrow({
        where: { id: refundId },
        include: this.include(),
      });
      const responseQueryDurationMs = Date.now() - responseQueryStartedAt;
      this.logger.log(
        JSON.stringify({
          event: "refund_request_completed",
          refundId,
          orderItemId: item.id,
          validationDurationMs: transactionStartedAt - requestStartedAt,
          transactionDurationMs,
          transactionStages,
          responseQueryDurationMs,
          totalDurationMs: Date.now() - requestStartedAt,
        }),
      );
      return this.serialize(refund);
    } catch (error) {
      if (this.isRefundDuplicateConstraintError(error)) {
        const concurrent = await this.prisma.refund.findUnique({
          where: { orderItemId: item.id },
          select: { buyerId: true },
        });
        if (concurrent && concurrent.buyerId === buyerId) {
          this.throwRefundAlreadyExists();
        }
      }
      if (!(error instanceof HttpException)) {
        this.logger.error(
          JSON.stringify({
            event: "refund_request_failed",
            orderItemId: item.id,
            validationDurationMs: transactionStartedAt - requestStartedAt,
            transactionDurationMs: Date.now() - transactionStartedAt,
            transactionStages,
            prismaCode:
              error instanceof Prisma.PrismaClientKnownRequestError
                ? error.code
                : undefined,
          }),
        );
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
    if (!refund)
      throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (refund.buyerId !== buyerId) {
      throw new ForbiddenException("Bạn không có quyền xem yêu cầu này.");
    }
    return this.serialize(refund);
  }

  async getMessengerRefundStatus(buyerId: string, identifier: string) {
    const refund = await this.prisma.refund.findFirst({
      where: {
        buyerId,
        OR: [
          { id: identifier },
          { order: { id: identifier } },
          { order: { orderNumber: identifier } },
        ],
      },
      select: {
        id: true,
        status: true,
        amount: true,
        reason: true,
        requestedAt: true,
        reviewedAt: true,
        completedAt: true,
        rejectedAt: true,
        updatedAt: true,
        order: { select: { orderNumber: true } },
        orderItem: { select: { productTitle: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (!refund) return null;
    return {
      refundId: refund.id,
      orderNumber: refund.order.orderNumber,
      productTitle: refund.orderItem.productTitle,
      status: refund.status,
      amount: Number(refund.amount),
      reason: refund.reason,
      requestedAt: refund.requestedAt,
      reviewedAt: refund.reviewedAt,
      completedAt: refund.completedAt,
      rejectedAt: refund.rejectedAt,
      updatedAt: refund.updatedAt,
    };
  }

  async updateDestination(
    buyerId: string,
    id: string,
    dto: UpdateRefundDestinationDto,
  ) {
    const destination = this.normalizeDestination(dto);
    const realtimeNotifications = await this.prisma.$transaction(async (tx) => {
      await this.lockRefund(tx, id);
      const refund = await tx.refund.findUnique({ where: { id } });
      if (!refund) {
        throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
      }
      if (refund.buyerId !== buyerId) {
        throw new ForbiddenException(
          "Bạn không có quyền sửa thông tin hoàn tiền này.",
        );
      }

      const mayBackfillMissingDestination =
        (refund.status === RefundStatus.APPROVED ||
          refund.status === RefundStatus.FAILED) &&
        !this.hasDestination(refund);
      if (
        refund.status !== RefundStatus.REQUESTED &&
        !mayBackfillMissingDestination
      ) {
        throw new BadRequestException({
          code: "REFUND_DESTINATION_IMMUTABLE",
          message:
            "Thông tin nhận hoàn tiền không thể thay đổi sau khi quản trị viên bắt đầu xử lý.",
        });
      }

      await tx.refund.update({
        where: { id },
        data: destination,
      });
      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          action: "refund.destination_updated",
          entityType: "refund",
          entityId: id,
          metadata: {
            bankCode: destination.refundBankCode,
            maskedAccountNumber: this.maskAccountNumber(
              destination.refundAccountNumber,
            ),
          },
        },
      });
    });
    return this.getMine(buyerId, id);
  }

  listAdmin(query: RefundQueryDto) {
    return this.list({}, query);
  }

  async getAdmin(id: string) {
    const refund = await this.prisma.refund.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!refund)
      throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    return this.serialize(refund);
  }

  async approve(actorId: string, id: string, dto: ReviewRefundDto) {
    const current = await this.prisma.refund.findUnique({ where: { id } });
    if (!current)
      throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (current.status === RefundStatus.APPROVED) return this.getAdmin(id);
    if (current.status !== RefundStatus.REQUESTED) {
      throw new BadRequestException(
        "Chỉ yêu cầu đang chờ mới có thể được chấp thuận.",
      );
    }

    this.assertManualDestination(current);
    const realtimeNotifications = await this.prisma.$transaction(async (tx) => {
      // Lock the order item before the refund row to preserve the financial
      // lock order used by dispute and wallet transitions.
      await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${current.orderItemId} FOR UPDATE`;
      await this.lockRefund(tx, id);
      const refund = await tx.refund.findUniqueOrThrow({ where: { id } });
      this.assertManualDestination(refund);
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
      return (
        (await this.userNotificationService?.notifyRefundTransition(
          id,
          UserNotificationType.REFUND_APPROVED,
          tx,
        )) ?? []
      );
    });
    this.userNotificationService?.emitRealtime(realtimeNotifications);
    return this.getAdmin(id);
  }

  async reject(actorId: string, id: string, dto: ReviewRefundDto) {
    const current = await this.prisma.refund.findUnique({ where: { id } });
    if (!current)
      throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (current.status === RefundStatus.REJECTED) return this.getAdmin(id);
    if (current.source === RefundSource.LATE_PAYMENT) {
      throw new BadRequestException(
        "Khoản tiền nhận sau khi hủy đơn bắt buộc phải được đối soát hoàn tiền.",
      );
    }
    if (!ACTIVE_REFUND_STATUSES.includes(current.status)) {
      throw new BadRequestException("Yêu cầu hoàn tiền không thể bị từ chối.");
    }

    const realtimeNotifications = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${current.orderItemId} FOR UPDATE`;
      await this.lockRefund(tx, id);
      const refund = await tx.refund.findUniqueOrThrow({ where: { id } });
      if (refund.status === RefundStatus.REJECTED) return [];
      if (!ACTIVE_REFUND_STATUSES.includes(refund.status)) {
        throw new BadRequestException("Yêu cầu hoàn tiền đã được xử lý.");
      }
      const events: RealtimeNotification[] = [];
      const linkedDispute = refund.disputeId
        ? await tx.dispute.findUnique({
            where: { id: refund.disputeId },
            select: { id: true, orderItemId: true, status: true },
          })
        : null;
      const activeDispute =
        linkedDispute &&
        (linkedDispute.status === DisputeStatus.open ||
          linkedDispute.status === DisputeStatus.in_review)
          ? linkedDispute
          : null;

      // Rejecting a refund attached to an active dispute is an explicit
      // seller-win outcome. Resolve the hold and dispute atomically so the
      // buyer claim cannot remain permanently deadlocked.
      let restored = false;
      if (activeDispute) {
        await tx.refund.update({
          where: { id },
          data: {
            status: RefundStatus.REJECTED,
            walletStatus: refund.walletStatus,
            providerStatus: "rejected",
            adminNote: dto.adminNote?.trim() || null,
            reviewedAt: new Date(),
            rejectedAt: new Date(),
            processedById: actorId,
            failureReason: null,
          },
        });
        restored =
          await this.walletService.restoreSaleTransactionAfterDisputeResolution(
            tx,
            { id: activeDispute.id, orderItemId: activeDispute.orderItemId },
          );
        if (restored) {
          await tx.refund.update({
            where: { id },
            data: { walletStatus: RefundWalletStatus.RELEASED },
          });
        }
        await tx.dispute.update({
          where: { id: activeDispute.id },
          data: {
            status: DisputeStatus.rejected,
            resolution:
              "Người bán thắng tranh chấp; yêu cầu hoàn tiền bị từ chối và tiền giữ đã được khôi phục.",
            resolvedById: actorId,
            resolvedAt: new Date(),
          },
        });
        events.push(
          ...((await this.userNotificationService?.notifyDisputeResolved(
            activeDispute.id,
            tx,
          )) ?? []),
        );
      } else {
        restored =
          await this.walletService.restoreSaleTransactionAfterRefundRejection(
            tx,
            refund,
          );
      }
      if (!activeDispute) {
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
      }
      await tx.auditLog.create({
        data: {
          actorId,
          action: "refund.rejected",
          entityType: "refund",
          entityId: id,
          metadata: {
            sellerFundsRestored: restored,
            disputeResolvedForSeller: Boolean(activeDispute),
          },
        },
      });
      return [
        ...events,
        ...((await this.userNotificationService?.notifyRefundTransition(
          id,
          UserNotificationType.REFUND_REJECTED,
          tx,
        )) ?? []),
      ];
    }, REFUND_FINANCIAL_TRANSACTION_OPTIONS);
    this.userNotificationService?.emitRealtime(realtimeNotifications);
    return this.getAdmin(id);
  }

  async completeManual(actorId: string, id: string, dto: CompleteRefundDto) {
    const reference = dto.manualRefundReference.trim();
    if (!reference) {
      throw new BadRequestException({
        code: "REFUND_REFERENCE_REQUIRED",
        message: "Mã giao dịch hoặc mã đối soát là bắt buộc.",
      });
    }
    const current = await this.prisma.refund.findUnique({ where: { id } });
    if (!current)
      throw new NotFoundException("Không tìm thấy yêu cầu hoàn tiền.");
    if (current.status === RefundStatus.COMPLETED) return this.getAdmin(id);
    if (
      current.status !== RefundStatus.APPROVED &&
      current.status !== RefundStatus.FAILED
    ) {
      throw new BadRequestException(
        "Yêu cầu phải được chấp thuận trước khi xác nhận hoàn tiền.",
      );
    }
    this.assertManualDestination(current);

    try {
      const realtimeNotifications = await this.prisma.$transaction(
        async (tx) => {
          const events: RealtimeNotification[] = [];
          await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${current.orderItemId} FOR UPDATE`;
          await this.lockRefund(tx, id);
          const refund = await tx.refund.findUniqueOrThrow({ where: { id } });
          if (refund.status === RefundStatus.COMPLETED) return events;
          if (
            refund.status !== RefundStatus.APPROVED &&
            refund.status !== RefundStatus.FAILED
          ) {
            throw new BadRequestException(
              "Yêu cầu hoàn tiền đã đổi trạng thái.",
            );
          }
          this.assertManualDestination(refund);
          const payment = await tx.payment.findUnique({
            where: { id: refund.paymentId },
            select: { status: true },
          });
          if (payment?.status !== PaymentStatus.success) {
            throw new BadRequestException(
              "Không thể hoàn một giao dịch chưa được xác nhận thanh toán.",
            );
          }

          const ledger =
            await this.walletService.reverseSaleTransactionForRefund(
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
              manualRefundReference: reference,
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
              where: {
                orderId: refund.orderId,
                status: RefundStatus.COMPLETED,
              },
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
            events.push(
              ...((await this.userNotificationService?.notifyDisputeResolved(
                refund.disputeId,
                tx,
              )) ?? []),
            );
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
          events.push(
            ...((await this.userNotificationService?.notifyRefundTransition(
              id,
              UserNotificationType.REFUND_COMPLETED,
              tx,
            )) ?? []),
          );
          return events;
        },
        REFUND_FINANCIAL_TRANSACTION_OPTIONS,
      );
      this.userNotificationService?.emitRealtime(realtimeNotifications);
    } catch (error) {
      await this.markFailed(id, actorId, error);
      throw error;
    }
    return this.getAdmin(id);
  }

  async createLatePaymentRefunds(tx: any, order: any, paymentId: string) {
    const items = Array.isArray(order.items) ? order.items : [];
    if (!items.length) return [];

    const orderItemIds = items.map((item: { id: string }) => item.id);
    const existing = await tx.refund.findMany({
      where: { orderItemId: { in: orderItemIds } },
      select: { id: true, orderItemId: true },
    });
    const existingByItem = new Map(
      existing.map((refund: { id: string; orderItemId: string }) => [
        refund.orderItemId,
        refund.id,
      ]),
    );
    const pendingItems = items.filter(
      (item: { id: string }) => !existingByItem.has(item.id),
    );
    const reviewedAt = new Date();
    const candidates = pendingItems.map((item: any) => ({
      id: randomUUID(),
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
      refundMethod: RefundMethod.MANUAL_BANK_TRANSFER,
      reviewedAt,
      metadata: { latePayment: true },
    }));
    if (candidates.length) {
      await tx.refund.createMany({ data: candidates, skipDuplicates: true });
    }

    const refunds = await tx.refund.findMany({
      where: { orderItemId: { in: orderItemIds } },
    });
    const newlyCreatedIds = new Set(candidates.map((refund) => refund.id));
    const createdRefunds = refunds.filter((refund: { id: string }) =>
      newlyCreatedIds.has(refund.id),
    );
    if (createdRefunds.length) {
      await tx.auditLog.createMany({
        data: createdRefunds.map((refund: any) => ({
          action: "refund.late_payment_required",
          entityType: "refund",
          entityId: refund.id,
          metadata: this.auditMetadata(refund),
        })),
      });
    }
    return items
      .map(
        (item: { id: string }) =>
          refunds.find(
            (refund: { orderItemId: string }) => refund.orderItemId === item.id,
          )?.id ?? existingByItem.get(item.id),
      )
      .filter((id): id is string => Boolean(id));
  }

  async attachLatePaymentSellerTransactions(tx: any, orderId: string) {
    const refunds = await tx.refund.findMany({
      where: {
        orderId,
        source: RefundSource.LATE_PAYMENT,
        sourceTransactionId: null,
      },
      select: { id: true, orderItemId: true, sellerId: true },
      orderBy: { id: "asc" },
    });
    if (!refunds.length) return;

    const transactions = await tx.sellerTransaction.findMany({
      where: {
        orderId,
        orderItemId: { in: refunds.map((refund: any) => refund.orderItemId) },
        type: SellerTransactionType.sale,
      },
      select: {
        id: true,
        orderItemId: true,
        sellerId: true,
        netAmount: true,
        platformFee: true,
      },
    });
    const transactionByItemAndSeller = new Map(
      transactions.map((transaction: any) => [
        `${transaction.orderItemId}\u0000${transaction.sellerId}`,
        transaction,
      ]),
    );
    const links = refunds
      .map((refund: any) => ({
        refund,
        transaction: transactionByItemAndSeller.get(
          `${refund.orderItemId}\u0000${refund.sellerId}`,
        ),
      }))
      .filter((link: any) => Boolean(link.transaction));
    if (!links.length) return;

    await tx.$executeRaw(Prisma.sql`
      UPDATE refunds
      SET source_transaction_id = CASE id
            ${Prisma.join(
              links.map(
                ({ refund, transaction }: any) =>
                  Prisma.sql`WHEN ${refund.id} THEN ${transaction.id}`,
              ),
              " ",
            )}
            ELSE source_transaction_id
          END,
          seller_amount = CASE id
            ${Prisma.join(
              links.map(
                ({ refund, transaction }: any) =>
                  Prisma.sql`WHEN ${refund.id} THEN ${transaction.netAmount}`,
              ),
              " ",
            )}
            ELSE seller_amount
          END,
          platform_fee = CASE id
            ${Prisma.join(
              links.map(
                ({ refund, transaction }: any) =>
                  Prisma.sql`WHEN ${refund.id} THEN ${transaction.platformFee}`,
              ),
              " ",
            )}
            ELSE platform_fee
          END,
          updated_at = NOW(3)
      WHERE id IN (${Prisma.join(links.map(({ refund }: any) => refund.id))})
        AND source_transaction_id IS NULL
    `);
  }

  private async list(where: Record<string, unknown>, query: RefundQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const finalWhere = {
      ...where,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { id: { contains: query.q } },
              { order: { orderNumber: { contains: query.q } } },
              { orderItem: { productTitle: { contains: query.q } } },
              { buyer: { email: { contains: query.q } } },
              { seller: { shopName: { contains: query.q } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.refund.findMany({
        where: finalWhere,
        include: this.include(),
        orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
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
      providerRefundId: refund.manualRefundReference,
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

  private normalizeDestination(dto: RefundDestinationDto) {
    if (
      typeof dto.bankCode !== "string" ||
      typeof dto.accountNumber !== "string" ||
      typeof dto.accountName !== "string"
    ) {
      throw new BadRequestException({
        code: "REFUND_DESTINATION_REQUIRED",
        message:
          "Cần có đầy đủ thông tin tài khoản nhận tiền trước khi gửi yêu cầu.",
      });
    }
    const bank = findBankByCode(dto.bankCode);
    if (!bank) {
      throw new BadRequestException({
        code: "REFUND_BANK_UNSUPPORTED",
        message: "Ngân hàng nhận hoàn tiền không được hỗ trợ.",
      });
    }
    const accountNumber = dto.accountNumber.trim();
    const accountName = dto.accountName.trim().replace(/\s+/gu, " ");
    if (
      accountNumber.length < 4 ||
      accountNumber.length > 50 ||
      /[\u0000-\u001F\u007F]/u.test(accountNumber)
    ) {
      throw new BadRequestException({
        code: "REFUND_DESTINATION_INVALID",
        message: "Số tài khoản nhận hoàn tiền không hợp lệ.",
      });
    }
    if (
      accountName.length < 2 ||
      accountName.length > 150 ||
      /[\u0000-\u001F\u007F]/u.test(accountName)
    ) {
      throw new BadRequestException({
        code: "REFUND_DESTINATION_INVALID",
        message: "Tên chủ tài khoản nhận hoàn tiền không hợp lệ.",
      });
    }
    return {
      refundMethod: RefundMethod.MANUAL_BANK_TRANSFER,
      refundBankCode: bank.code,
      refundBankName: bank.name,
      refundAccountNumber: accountNumber,
      refundAccountName: accountName,
    };
  }

  private hasDestination(refund: {
    refundMethod?: RefundMethod | null;
    refundBankCode?: string | null;
    refundBankName?: string | null;
    refundAccountNumber?: string | null;
    refundAccountName?: string | null;
  }) {
    return Boolean(
      refund.refundMethod === RefundMethod.MANUAL_BANK_TRANSFER &&
      refund.refundBankCode?.trim() &&
      refund.refundBankName?.trim() &&
      refund.refundAccountNumber?.trim() &&
      refund.refundAccountName?.trim(),
    );
  }

  private assertManualDestination(refund: {
    refundMethod?: RefundMethod | null;
    refundBankCode?: string | null;
    refundBankName?: string | null;
    refundAccountNumber?: string | null;
    refundAccountName?: string | null;
  }) {
    if (!this.hasDestination(refund)) {
      throw new BadRequestException({
        code: "REFUND_DESTINATION_REQUIRED",
        message:
          "Cần có đầy đủ thông tin tài khoản nhận tiền trước khi xử lý hoàn tiền.",
      });
    }
  }

  private maskAccountNumber(accountNumber: string) {
    const visible = accountNumber.slice(-4);
    return `${"*".repeat(Math.max(4, accountNumber.length - visible.length))}${visible}`;
  }

  private lockRefund(tx: any, id: string) {
    return tx.$queryRaw`SELECT id FROM refunds WHERE id = ${id} FOR UPDATE`;
  }

  private throwRefundAlreadyExists(): never {
    throw new ConflictException({
      code: "REFUND_ALREADY_EXISTS",
      message: "Đã tồn tại yêu cầu hoàn tiền cho sản phẩm này.",
    });
  }

  private isRefundDuplicateConstraintError(error: unknown) {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== "P2002"
    ) {
      return false;
    }
    const target = JSON.stringify(error.meta?.target ?? "");
    return /refunds_(?:order_item_id|idempotency_key)_key|orderItemId|idempotencyKey/i.test(
      target,
    );
  }
}
