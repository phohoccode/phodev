import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RoleName,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../auth/mail.service";
import { WalletService } from "../wallet/wallet.service";
import { CreatePayosPaymentDto } from "./dto/create-payos-payment.dto";
import { MockPaymentDto } from "./dto/mock-payment.dto";
import { OrderQueryDto } from "../orders/dto/order-query.dto";
import { PayosService } from "./payos.service";
import { CouponsService } from "../coupons/coupons.service";
import { RefundsService } from "../refunds/refunds.service";
import { UserNotificationService } from "../notifications/user-notification.service";
import { SellerRankingService } from "../sellers/seller-ranking.service";
import type { RealtimeNotification } from "../notifications/user-notification-realtime.service";
import { DatabaseObservabilityService } from "../common/database/database-observability.service";

export const ORDER_NOT_PAYABLE_CODE = "ORDER_NOT_PAYABLE";
const PAYMENT_PREVIEW_LIMIT = 20;
const PAYOS_TRANSACTION_WARN_MS = 1_000;
const DEFAULT_PAYOS_TRANSACTION_TIMEOUT_MS = 5_000;
const DEFAULT_PAYOS_TRANSACTION_MAX_WAIT_MS = 2_000;

type PayosPaymentConfirmation = {
  orderCode: string | number;
  amount: number;
  code: string;
  desc?: string | null;
  reference?: string | null;
  paymentLinkId?: string | null;
};

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payosService: PayosService,
    private readonly walletService: WalletService,
    private readonly mailService: MailService,
    private readonly couponsService: CouponsService,
    private readonly refundsService: RefundsService,
    @Optional()
    private readonly userNotificationService?: UserNotificationService,
    @Optional()
    private readonly sellerRankingService?: SellerRankingService,
    @Optional()
    private readonly databaseObservability?: DatabaseObservabilityService,
  ) {}

  async payMock(userId: string, dto: MockPaymentDto) {
    if (process.env.NODE_ENV === "production") {
      throw new NotFoundException();
    }
    await this.couponsService.expireReservations();
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true },
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException("Không tìm thấy đơn hàng.");
    }

    if (order.userId !== userId) {
      throw new ForbiddenException(
        "Bạn không có quyền thanh toán đơn hàng này.",
      );
    }

    if (order.status === OrderStatus.paid) {
      throw new BadRequestException("Đơn hàng này đã được thanh toán.");
    }

    if (
      order.status !== OrderStatus.pending &&
      order.status !== OrderStatus.cancelled
    ) {
      throw new BadRequestException("Đơn hàng này chưa thể thanh toán.");
    }
    const shouldSucceed = dto.shouldSucceed ?? true;
    const paymentStatus = shouldSucceed
      ? PaymentStatus.success
      : PaymentStatus.failed;

    const result = await this.prisma.$transaction(async (tx) => {
      const realtimeNotifications: RealtimeNotification[] = [];
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`;
      const currentOrder = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          items: {
            include: { seller: { select: { userId: true } } },
          },
        },
      });
      if (
        currentOrder.status !== OrderStatus.pending &&
        currentOrder.status !== OrderStatus.cancelled
      ) {
        throw new BadRequestException("Đơn hàng này đã được thanh toán.");
      }
      const payment = await tx.payment.create({
        data: {
          orderId: currentOrder.id,
          userId,
          amount: currentOrder.total,
          method: PaymentMethod.mock,
          status: paymentStatus,
          transactionId: `MOCK-${Date.now()}`,
          paidAt: shouldSucceed ? new Date() : null,
          failedReason: shouldSucceed ? null : "Mock payment failed",
          providerData: {
            gateway: "mock",
            shouldSucceed,
          },
        },
      });

      if (shouldSucceed) {
        const latePayment = currentOrder.status === OrderStatus.cancelled;
        const updatedOrder = await tx.order.updateMany({
          where: {
            id: currentOrder.id,
            status: { in: [OrderStatus.pending, OrderStatus.cancelled] },
          },
          data: {
            status: OrderStatus.paid,
            paidAt: new Date(),
          },
        });
        if (updatedOrder.count !== 1) {
          throw new BadRequestException("Đơn hàng này đã được thanh toán.");
        }

        if (latePayment) {
          await this.refundsService.createLatePaymentRefunds(
            tx,
            currentOrder,
            payment.id,
          );
          await this.couponsService.reconcilePaidOrderRedemptions(
            tx,
            currentOrder.id,
            currentOrder.items,
          );
        } else {
          await this.couponsService.consumeOrderRedemptions(
            tx,
            currentOrder.id,
          );
        }

        await this.incrementProductSales(tx, currentOrder.items);

        await this.walletService.recordPayosSale(
          tx,
          payment.id,
          currentOrder.id,
          {
            source: "mock_payment",
            transactionId: payment.transactionId,
          },
          currentOrder.items,
          { inspectRiskState: latePayment },
        );
        if (latePayment) {
          await this.refundsService.attachLatePaymentSellerTransactions(
            tx,
            currentOrder.id,
          );
        }

        await tx.cartItem.deleteMany({
          where: { cart: { userId: currentOrder.userId } },
        });
        realtimeNotifications.push(
          ...((await this.userNotificationService?.notifyOrderPaid(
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
          )) ?? []),
        );
      } else {
        await this.couponsService.releaseOrderRedemptions(tx, currentOrder.id);
      }

      return { payment, realtimeNotifications };
    });

    // The transaction has committed before realtime invalidation is emitted.
    if (shouldSucceed) this.sellerRankingService?.invalidateCache();
    this.userNotificationService?.emitRealtime(result.realtimeNotifications);

    return this.serializePayment(result.payment);
  }

  async findOne(userId: string, role: RoleName, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { order: true },
    });

    if (!payment) {
      throw new NotFoundException("Không tìm thấy giao dịch thanh toán.");
    }

    if (role !== RoleName.admin && payment.userId !== userId) {
      throw new ForbiddenException(
        "Bạn không có quyền xem giao dịch thanh toán này.",
      );
    }

    return this.serializePayment(payment);
  }

  async cancelOrder(
    actorId: string,
    orderId: string,
    actorRole: RoleName = RoleName.user,
  ) {
    const snapshot = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { select: { id: true, couponId: true } },
        payments: {
          where: {
            method: PaymentMethod.payos,
            status: { not: PaymentStatus.success },
            OR: [
              { providerTransactionId: { not: null } },
              { orderCode: { not: null } },
            ],
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        },
        couponRedemptions: {
          select: { orderItemId: true, status: true, expiresAt: true },
        },
      },
    });
    if (!snapshot || snapshot.deletedAt) {
      throw new NotFoundException("Không tìm thấy đơn hàng.");
    }
    if (actorRole !== RoleName.admin && snapshot.userId !== actorId) {
      throw new ForbiddenException("Bạn không có quyền hủy đơn hàng này.");
    }
    if (
      snapshot.status === OrderStatus.paid ||
      snapshot.status === OrderStatus.refunded
    ) {
      throw new BadRequestException(
        "Đơn hàng đã thanh toán phải đi qua quy trình hoàn tiền.",
      );
    }
    if (snapshot.status === OrderStatus.cancelled) {
      return this.getOrderPaymentStatus(actorId, actorRole, orderId);
    }

    const transactionResult = await this.prisma.$transaction(async (tx) => {
      let realtimeNotifications: RealtimeNotification[] = [];
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const current = await tx.order.findUnique({
        where: { id: orderId },
        select: { status: true },
      });
      if (!current) throw new NotFoundException("Không tìm thấy đơn hàng.");
      if (current.status === OrderStatus.cancelled) return;
      if (current.status !== OrderStatus.pending) {
        throw new BadRequestException(
          "Đơn hàng đã thanh toán phải đi qua quy trình hoàn tiền.",
        );
      }

      const cancelled = await tx.order.updateMany({
        where: { id: orderId, status: OrderStatus.pending },
        data: { status: OrderStatus.cancelled },
      });
      if (cancelled.count !== 1) {
        throw new BadRequestException("Đơn hàng đã được xử lý đồng thời.");
      }
      await tx.payment.updateMany({
        where: { orderId, status: { not: PaymentStatus.success } },
        data: {
          intentKey: null,
          status: PaymentStatus.cancelled,
          failedReason: "Order cancelled by buyer",
        },
      });
      await this.couponsService.releaseOrderRedemptions(tx, orderId);
      await tx.auditLog.create({
        data: {
          actorId,
          action: "order.cancelled",
          entityType: "order",
          entityId: orderId,
          metadata: {
            previousStatus: current.status,
            newStatus: OrderStatus.cancelled,
          },
        },
      });
      realtimeNotifications =
        (await this.userNotificationService?.notifyOrderCancelled(
          orderId,
          tx,
        )) ?? [];
      return realtimeNotifications;
    });
    this.userNotificationService?.emitRealtime(transactionResult);

    for (const payment of snapshot.payments) {
      if (
        payment.method !== PaymentMethod.payos ||
        payment.status === PaymentStatus.success
      ) {
        continue;
      }
      const providerIdentifier =
        payment.providerTransactionId ??
        (payment.orderCode ? Number(payment.orderCode) : null);
      if (!providerIdentifier) continue;
      try {
        await this.payosService.cancelPaymentLink(providerIdentifier);
      } catch (error) {
        this.logger.warn(
          JSON.stringify({
            event: "payment.payos.cancel_link_failed",
            orderId,
            paymentId: payment.id,
            reason: error instanceof Error ? error.message : "unknown error",
          }),
        );
      }
    }

    return this.getOrderPaymentStatus(actorId, actorRole, orderId);
  }

  async findByOrder(userId: string, role: RoleName, orderId: string) {
    await this.assertOrderPaymentAccess(userId, role, orderId);

    const payments = await this.prisma.payment.findMany({
      where: { orderId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    return payments.map((payment) => this.serializePayment(payment));
  }

  /** Paginated payment-attempt history; the legacy array route remains intact. */
  async findByOrderPage(
    userId: string,
    role: RoleName,
    orderId: string,
    query: OrderQueryDto = {},
  ) {
    await this.assertOrderPaymentAccess(userId, role, orderId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { orderId };
    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return this.paginate(
      payments.map((payment) => this.serializePayment(payment)),
      total,
      page,
      limit,
    );
  }

  private async assertOrderPaymentAccess(
    userId: string,
    role: RoleName,
    orderId: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { userId: true },
    });
    if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
    if (role !== RoleName.admin && order.userId !== userId) {
      throw new ForbiddenException(
        "Bạn không có quyền xem các giao dịch thanh toán này.",
      );
    }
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

  async createPayosPayment(userId: string, dto: CreatePayosPaymentDto) {
    await this.couponsService.expireReservations();
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        items: true,
        payments: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: PAYMENT_PREVIEW_LIMIT,
        },
      },
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException("Không tìm thấy đơn hàng.");
    }

    if (order.userId !== userId) {
      throw new ForbiddenException(
        "Bạn không có quyền thanh toán đơn hàng này.",
      );
    }

    if (order.status === OrderStatus.paid) {
      const payment = order.payments.find(
        (item) => item.method === PaymentMethod.payos,
      );
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentAction: "NONE",
        payment: payment ? this.serializePayment(payment) : null,
      };
    }

    if (
      order.payments.some((payment) =>
        this.isExternallyPaidUnfinalized(payment),
      )
    ) {
      throw new ConflictException({
        code: "PAYMENT_REVIEW_REQUIRED",
        message:
          "PayOS da ghi nhan thanh toan. Don hang dang duoc doi soat; khong tao thanh toan moi.",
        orderId: order.id,
      });
    }

    if (order.status !== OrderStatus.pending) {
      throw this.orderNotPayable(order.id, order.status);
    }

    const activePayment = this.activePayosPayment(order.payments);
    const expiredPayment = activePayment
      ? undefined
      : order.payments.find(
          (payment) =>
            payment.method === PaymentMethod.payos &&
            payment.status === PaymentStatus.pending &&
            payment.checkoutUrl &&
            (this.isPayosPaymentExpired(payment) ||
              this.isTerminalPayosProviderStatus(payment)),
        );
    const expiredPaymentIdentifier =
      expiredPayment?.providerTransactionId ??
      (expiredPayment?.orderCode ? Number(expiredPayment.orderCode) : null);
    if (expiredPaymentIdentifier) {
      const reconciled = await this.reconcilePayosPayment(
        userId,
        RoleName.user,
        order.id,
        { preserveCouponReservation: true },
      );
      if (reconciled.status !== OrderStatus.pending) return reconciled;
      const providerStatus = reconciled.payment?.providerStatus?.toUpperCase();
      if (
        !providerStatus ||
        !["CANCELLED", "EXPIRED", "FAILED"].includes(providerStatus)
      ) {
        throw new ConflictException(
          "Phiên thanh toán cũ đang được xác minh. Vui lòng thử lại sau ít giây.",
        );
      }
    }

    await this.prisma.$transaction((tx) =>
      this.couponsService.assertOrderReservations(tx, order.id),
    );

    const existingPayment = order.payments.find(
      (payment) =>
        payment.method === PaymentMethod.payos &&
        payment.status === PaymentStatus.pending &&
        payment.checkoutUrl &&
        this.isActivePayosPayment(payment),
    );

    if (existingPayment) {
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentAction: "RESUME",
        payment: this.serializePayment(existingPayment),
      };
    }

    const amount = Math.round(Number(order.total));
    if (amount <= 0) {
      throw new BadRequestException("Số tiền đơn hàng không hợp lệ.");
    }

    const intent = await this.claimPayosIntent(order, userId);
    if (!intent.shouldCreateLink) {
      const responseStatus =
        intent.payment.status === PaymentStatus.success
          ? OrderStatus.paid
          : order.status;
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: responseStatus,
        paymentAction: responseStatus === OrderStatus.paid ? "NONE" : "RESUME",
        payment: this.serializePayment(intent.payment),
      };
    }

    const orderCode = this.generateOrderCode();
    let paymentLink: Awaited<ReturnType<PayosService["createPaymentLink"]>>;
    try {
      paymentLink = await this.payosService.createPaymentLink({
        orderId: order.id,
        orderCode,
        amount,
        description: `CodeMarket ${order.orderNumber}`.slice(0, 25),
        items: order.items.map((item) => ({
          name: item.productTitle.slice(0, 50),
          quantity: item.quantity,
          price: Math.round(Number(item.totalPrice)),
        })),
      });
    } catch (error) {
      await this.prisma.payment.updateMany({
        where: {
          id: intent.payment.id,
          status: PaymentStatus.pending,
          checkoutUrl: null,
        },
        data: {
          intentKey: null,
          status: PaymentStatus.failed,
          failedReason: "Không thể khởi tạo liên kết payOS.",
          providerData: {
            creationState: "failed",
            failedAt: new Date().toISOString(),
          },
        },
      });
      this.logger.warn(
        JSON.stringify({
          event: "payment.payos.intent_creation_failed",
          orderId: order.id,
          paymentId: intent.payment.id,
        }),
      );
      throw error;
    }

    const paymentId = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`;
      const currentOrder = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        select: { status: true },
      });
      if (currentOrder.status !== OrderStatus.pending) {
        await tx.payment.updateMany({
          where: {
            id: intent.payment.id,
            status: { not: PaymentStatus.success },
          },
          data: {
            intentKey: null,
            status: PaymentStatus.cancelled,
            failedReason: "Order became non-payable during payment creation",
          },
        });
        return null;
      }

      const finalized = await tx.payment.updateMany({
        where: {
          id: intent.payment.id,
          orderId: order.id,
          status: PaymentStatus.pending,
          intentKey: `payos:${order.id}`,
        },
        data: {
          orderCode: String(paymentLink.orderCode),
          checkoutUrl: paymentLink.checkoutUrl,
          qrCode: paymentLink.qrCode,
          expiredAt: paymentLink.expiredAt
            ? new Date(paymentLink.expiredAt * 1000)
            : null,
          providerTransactionId: paymentLink.paymentLinkId,
          providerData: paymentLink as any,
          failedReason: null,
        },
      });
      if (finalized.count !== 1) return null;
      return intent.payment.id;
    });

    if (!paymentId) {
      try {
        await this.payosService.cancelPaymentLink(
          paymentLink.paymentLinkId || paymentLink.orderCode,
          "Đơn hàng không còn đủ điều kiện thanh toán",
        );
      } catch (error) {
        this.logger.warn(
          JSON.stringify({
            event: "payment.payos.cancel_after_creation_race_failed",
            orderId: order.id,
            paymentId: intent.payment.id,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
      const currentOrder = await this.prisma.order.findUnique({
        where: { id: order.id },
        select: { status: true },
      });
      throw this.orderNotPayable(
        order.id,
        currentOrder?.status ?? OrderStatus.cancelled,
      );
    }

    const payment = await this.prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    const responseStatus =
      payment.status === PaymentStatus.success
        ? OrderStatus.paid
        : order.status;
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: responseStatus,
      paymentAction: responseStatus === OrderStatus.paid ? "NONE" : "RESUME",
      payment: this.serializePayment(payment),
    };
  }

  async handlePayosWebhook(body: any) {
    if (!body?.data || Object.keys(body.data).length === 0) {
      return { success: true };
    }

    const data = await this.payosService.verifyWebhook(body);

    const orderCode = String(data.orderCode);
    const payment = await this.prisma.payment.findFirst({
      where: {
        orderCode,
        method: PaymentMethod.payos,
      },
      include: {
        order: {
          include: {
            items: {
              include: { seller: { select: { userId: true } } },
            },
          },
        },
      },
    });

    if (!payment) {
      return {
        success: true,
        message: "Không tìm thấy giao dịch thanh toán, bỏ qua webhook.",
      };
    }

    const amountMatched = Math.round(Number(payment.amount)) === data.amount;
    if (!amountMatched) {
      throw new BadRequestException(
        "Số tiền thanh toán không khớp với đơn hàng.",
      );
    }
    if (
      payment.providerTransactionId &&
      data.paymentLinkId &&
      String(payment.providerTransactionId) !== String(data.paymentLinkId)
    ) {
      throw new BadRequestException(
        "Liên kết thanh toán từ payOS không khớp với đơn hàng.",
      );
    }

    const webhookSnapshot = {
      orderCode,
      code: data.code,
      desc: data.desc,
      amount: data.amount,
      reference: data.reference,
      paymentLinkId: data.paymentLinkId,
    };

    const isPaid = data.code === "00";
    if (!isPaid) {
      await this.prisma.$transaction(async (tx) => {
        const currentOrder = await tx.order.findUnique({
          where: { id: payment.orderId },
          select: { status: true },
        });
        if (!currentOrder || currentOrder.status === OrderStatus.paid) return;

        const failed = await tx.payment.updateMany({
          where: { id: payment.id, status: { not: PaymentStatus.success } },
          data: {
            intentKey: null,
            status: PaymentStatus.failed,
            failedReason: data.desc,
            rawWebhook: webhookSnapshot,
          },
        });
        if (failed.count > 0) {
          await this.couponsService.releaseOrderRedemptions(
            tx,
            payment.orderId,
          );
        }
      });
      return { success: true };
    }

    await this.finalizePayosPayment(payment.id, data);

    return { success: true };
  }

  async reconcilePayosPayment(
    userId: string,
    role: RoleName,
    orderId: string,
    options: { preserveCouponReservation?: boolean } = {},
  ) {
    const current = await this.getOrderPaymentStatus(userId, role, orderId);
    if (current.status === OrderStatus.paid) {
      const finalizedPayment = await this.prisma.payment.findFirst({
        where: {
          orderId,
          method: PaymentMethod.payos,
          status: PaymentStatus.success,
        },
        include: {
          order: {
            include: {
              items: {
                include: { seller: { select: { userId: true } } },
              },
            },
          },
        },
        orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      });
      if (finalizedPayment) await this.runPayosPostCommit(finalizedPayment);
      return current;
    }

    const payment = await this.prisma.payment.findFirst({
      where: {
        orderId,
        ...(role === RoleName.admin ? {} : { userId }),
        method: PaymentMethod.payos,
        status: PaymentStatus.pending,
      },
      include: { order: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (!payment || payment.order.status !== OrderStatus.pending)
      return current;

    const providerIdentifier =
      payment.providerTransactionId ??
      (payment.orderCode ? Number(payment.orderCode) : null);
    if (!providerIdentifier) return current;

    let providerPayment: Awaited<ReturnType<PayosService["getPaymentLink"]>>;
    try {
      providerPayment =
        await this.payosService.getPaymentLink(providerIdentifier);
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: "payment.payos.reconciliation_failed",
          orderId,
          paymentId: payment.id,
          reason: error instanceof Error ? error.message : "unknown",
        }),
      );
      throw new ServiceUnavailableException(
        "Không thể kiểm tra thanh toán lúc này. Vui lòng thử lại sau.",
      );
    }
    const expectedOrderCode = payment.orderCode
      ? String(payment.orderCode)
      : undefined;
    if (
      !expectedOrderCode ||
      (payment.providerTransactionId &&
        String(providerPayment.id) !== String(payment.providerTransactionId)) ||
      String(providerPayment.orderCode) !== expectedOrderCode ||
      Math.round(Number(providerPayment.amount)) !==
        Math.round(Number(payment.amount))
    ) {
      this.logger.warn(
        JSON.stringify({
          event: "payment.payos.reconciliation_mismatch",
          orderId,
          paymentId: payment.id,
        }),
      );
      throw new BadRequestException(
        "Thông tin thanh toán từ payOS không khớp với đơn hàng.",
      );
    }

    const providerStatus = String(providerPayment.status).toUpperCase();
    const providerSnapshot = {
      status: providerStatus,
      amountPaid: providerPayment.amountPaid,
      amountRemaining: providerPayment.amountRemaining,
      checkedAt: new Date().toISOString(),
    };

    if (providerStatus === "PAID") {
      if (
        Math.round(Number(providerPayment.amountPaid)) !==
        Math.round(Number(payment.amount))
      ) {
        this.logger.warn(
          JSON.stringify({
            event: "payment.payos.reconciliation_amount_mismatch",
            orderId,
            paymentId: payment.id,
          }),
        );
        await this.storeProviderStatus(
          payment.id,
          {
            ...providerSnapshot,
            reconciliationState: "amount_mismatch",
          },
          "payOS reported PAID with a mismatched paid amount; manual review required",
        );
        throw new BadRequestException(
          "Số tiền thanh toán từ payOS không khớp với đơn hàng.",
        );
      }

      await this.storeProviderStatus(payment.id, providerSnapshot);
      const transactions = providerPayment.transactions ?? [];
      const transaction = transactions[transactions.length - 1];
      await this.finalizePayosPayment(payment.id, {
        orderCode: providerPayment.orderCode,
        amount: Number(providerPayment.amountPaid),
        code: "00",
        desc: "payOS payment reconciliation",
        reference: transaction?.reference ?? null,
        paymentLinkId: providerPayment.id,
      });
    } else if (["CANCELLED", "EXPIRED", "FAILED"].includes(providerStatus)) {
      await this.markPayosPaymentFailed(
        payment.id,
        `payOS payment ${providerStatus.toLowerCase()}`,
        providerSnapshot,
        providerStatus === "CANCELLED" || providerStatus === "EXPIRED"
          ? PaymentStatus.cancelled
          : PaymentStatus.failed,
        !options.preserveCouponReservation,
      );
    } else {
      await this.storeProviderStatus(payment.id, providerSnapshot);
    }

    return this.getOrderPaymentStatus(userId, role, orderId);
  }

  async getOrderPaymentStatus(userId: string, role: RoleName, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { select: { id: true, couponId: true } },
        payments: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: PAYMENT_PREVIEW_LIMIT,
        },
        couponRedemptions: {
          select: { orderItemId: true, status: true, expiresAt: true },
        },
      },
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException("Không tìm thấy đơn hàng.");
    }

    if (role !== RoleName.admin && order.userId !== userId) {
      throw new ForbiddenException("Bạn không có quyền xem đơn hàng này.");
    }

    const payment =
      this.activePayosPayment(order.payments) ??
      order.payments.find((item) => item.method === PaymentMethod.payos) ??
      order.payments[0];
    const externallyPaidUnfinalized = order.payments.some((item) =>
      this.isExternallyPaidUnfinalized(item),
    );
    const paymentAction =
      order.status !== OrderStatus.pending ||
      externallyPaidUnfinalized ||
      payment?.status === PaymentStatus.success
        ? "NONE"
        : this.activePayosPayment(order.payments)
          ? "RESUME"
          : this.canRetryPayment(order)
            ? "RETRY"
            : "NONE";
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentAction,
      paidAt: order.paidAt,
      total: Number(order.total),
      payment: payment ? this.serializePayment(payment) : null,
    };
  }

  async getMessengerPaymentStatus(userId: string, identifier: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        userId,
        deletedAt: null,
        OR: [{ id: identifier }, { orderNumber: identifier }],
      },
      select: {
        orderNumber: true,
        status: true,
        paidAt: true,
        payments: {
          select: {
            status: true,
            method: true,
            amount: true,
            expiredAt: true,
            paidAt: true,
            createdAt: true,
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
        },
      },
    });
    if (!order) return null;
    const payment = order.payments[0];
    const status =
      payment?.status === PaymentStatus.pending &&
      payment.expiredAt &&
      payment.expiredAt <= new Date()
        ? "EXPIRED"
        : (payment?.status ?? "NOT_STARTED").toUpperCase();
    return {
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      paymentStatus: status,
      method: payment?.method ?? null,
      amount: payment ? Number(payment.amount) : null,
      paidAt: payment?.paidAt ?? order.paidAt,
      createdAt: payment?.createdAt ?? null,
    };
  }

  private serializePayment(payment: any) {
    const providerData =
      payment.providerData && typeof payment.providerData === "object"
        ? (payment.providerData as Record<string, unknown>)
        : {};
    const bank = {
      bin: typeof providerData.bin === "string" ? providerData.bin : undefined,
      accountNumber:
        typeof providerData.accountNumber === "string"
          ? providerData.accountNumber
          : undefined,
      accountName:
        typeof providerData.accountName === "string"
          ? providerData.accountName
          : undefined,
    };
    const hasBankDetails = Object.values(bank).some(Boolean);
    const storedProviderStatus =
      typeof providerData.status === "string" ? providerData.status : undefined;
    const paymentExpired = this.isPayosPaymentExpired(payment);
    return {
      id: payment.id,
      orderId: payment.orderId,
      amount: Number(payment.amount),
      method: payment.method,
      status: payment.status,
      checkoutUrl: payment.checkoutUrl,
      qrCode: payment.qrCode,
      orderCode: payment.orderCode,
      paymentLinkId: payment.providerTransactionId,
      expiredAt: payment.expiredAt,
      isExpired: paymentExpired,
      paidAt: payment.paidAt,
      currency:
        typeof providerData.currency === "string"
          ? providerData.currency
          : undefined,
      transferDescription:
        typeof providerData.description === "string"
          ? providerData.description
          : undefined,
      providerStatus: storedProviderStatus,
      requiresManualReview:
        providerData.reconciliationState === "amount_mismatch",
      ...(hasBankDetails ? { bank } : {}),
    };
  }

  private async finalizePayosPayment(
    paymentId: string,
    data: PayosPaymentConfirmation,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: {
          include: {
            items: {
              include: { seller: { select: { userId: true } } },
            },
          },
        },
      },
    });
    if (!payment || payment.method !== PaymentMethod.payos) return;
    if (
      Math.round(Number(payment.amount)) !== Math.round(Number(data.amount))
    ) {
      throw new BadRequestException(
        "Số tiền thanh toán không khớp với đơn hàng.",
      );
    }
    if (
      payment.orderCode &&
      String(payment.orderCode) !== String(data.orderCode)
    ) {
      throw new BadRequestException("Mã thanh toán không khớp với đơn hàng.");
    }

    const webhookSnapshot = {
      orderCode: String(data.orderCode),
      code: data.code,
      desc: data.desc,
      amount: data.amount,
      reference: data.reference,
      paymentLinkId: data.paymentLinkId,
    };
    let couponReconciliationIssues: Awaited<
      ReturnType<CouponsService["reconcilePaidOrderRedemptions"]>
    > = [];
    const configuredTimeoutMs = this.payosTransactionTimeoutMs();
    const configuredMaxWaitMs = this.payosTransactionMaxWaitMs();
    const finalizationStartedAt = Date.now();
    let transactionStartedAt = 0;
    let transactionAcquiredAt = 0;
    const transactionPhases: Record<string, number> = {};
    const transactionOperationCounts: Record<string, number> = {};
    let lastCompletedPhase = "PAYMENT_PREPARE";
    let preparedWallets:
      | Awaited<ReturnType<WalletService["preparePayosSale"]>>
      | undefined;
    try {
      if (payment.status !== PaymentStatus.success) {
        const prepareStartedAt = Date.now();
        preparedWallets = await this.walletService.preparePayosSale(
          payment.order.items,
        );
        transactionPhases.PAYMENT_PREPARE_WALLETS =
          Date.now() - prepareStartedAt;
      }

      transactionStartedAt = Date.now();
      const result = await this.prisma.$transaction(
        async (tx) => {
          transactionAcquiredAt = Date.now();
          let phaseStartedAt = Date.now();
          const lockedRows = await tx.$queryRaw<
            Array<{ orderStatus: OrderStatus; paymentStatus: PaymentStatus }>
          >(Prisma.sql`
          SELECT o.status AS orderStatus, p.status AS paymentStatus
          FROM orders o
          INNER JOIN payments p ON p.order_id = o.id
          WHERE o.id = ${payment.orderId} AND p.id = ${payment.id}
          FOR UPDATE
        `);
          const locked = lockedRows[0];
          if (!locked) {
            throw new NotFoundException("Khong tim thay giao dich thanh toan.");
          }
          transactionPhases.PAYMENT_TX_LOCK = Date.now() - phaseStartedAt;
          transactionOperationCounts.PAYMENT_TX_LOCK = 1;
          lastCompletedPhase = "PAYMENT_TX_LOCK";

          if (locked.paymentStatus === PaymentStatus.success) {
            if (
              locked.orderStatus === OrderStatus.paid ||
              locked.orderStatus === OrderStatus.refunded
            ) {
              return {
                finalized: false,
                shouldRunPostCommit: locked.orderStatus === OrderStatus.paid,
              };
            }
            throw new ConflictException(
              "Trang thai thanh toan va don hang khong nhat quan; can doi soat thu cong.",
            );
          }
          if (
            locked.orderStatus !== OrderStatus.pending &&
            locked.orderStatus !== OrderStatus.cancelled
          ) {
            throw new ConflictException(
              "Don hang khong con o trang thai co the ghi nhan thanh toan.",
            );
          }

          phaseStartedAt = Date.now();
          const updatedOrder = await tx.order.updateMany({
            where: {
              id: payment.orderId,
              status: locked.orderStatus,
            },
            data: { status: OrderStatus.paid, paidAt: new Date() },
          });
          if (updatedOrder.count !== 1) {
            throw new ConflictException(
              "Trang thai don hang da thay doi trong luc ghi nhan thanh toan.",
            );
          }
          const updatedPayment = await tx.payment.updateMany({
            where: {
              id: payment.id,
              status: { not: PaymentStatus.success },
            },
            data: {
              status: PaymentStatus.success,
              transactionId: data.reference ?? null,
              providerTransactionId:
                data.paymentLinkId ?? payment.providerTransactionId,
              paidAt: new Date(),
              rawWebhook: webhookSnapshot,
            },
          });
          if (updatedPayment.count !== 1) {
            throw new ConflictException(
              "Trang thai thanh toan da thay doi trong luc doi soat.",
            );
          }
          transactionPhases.PAYMENT_TX_FINALIZE = Date.now() - phaseStartedAt;
          transactionOperationCounts.PAYMENT_TX_FINALIZE = 2;
          lastCompletedPhase = "PAYMENT_TX_FINALIZE";
          const latePayment = locked.orderStatus === OrderStatus.cancelled;

          phaseStartedAt = Date.now();
          if (latePayment) {
            await this.refundsService.createLatePaymentRefunds(
              tx,
              payment.order,
              payment.id,
            );
          }
          couponReconciliationIssues =
            await this.couponsService.reconcilePaidOrderRedemptions(
              tx,
              payment.orderId,
              payment.order.items,
            );
          transactionPhases.PAYMENT_TX_COUPON = Date.now() - phaseStartedAt;
          transactionOperationCounts.PAYMENT_TX_COUPON = 1;
          lastCompletedPhase = "PAYMENT_TX_COUPON";
          phaseStartedAt = Date.now();
          await this.incrementProductSales(tx, payment.order.items);
          transactionPhases.PAYMENT_TX_LEDGER_PURCHASE =
            Date.now() - phaseStartedAt;
          transactionOperationCounts.PAYMENT_TX_LEDGER_PURCHASE = 1;
          phaseStartedAt = Date.now();
          const ledgerMetrics = await this.walletService.recordPayosSale(
            tx,
            payment.id,
            payment.orderId,
            {
              source: "payos_webhook",
              orderCode: String(data.orderCode),
              reference: data.reference,
              paymentLinkId: data.paymentLinkId,
            },
            payment.order.items,
            {
              preparedWallets,
              inspectRiskState: latePayment,
            },
          );
          for (const [name, metric] of Object.entries(ledgerMetrics)) {
            transactionPhases[name] = metric.durationMs;
            transactionOperationCounts[name] = metric.operationCount;
          }
          if (latePayment) {
            await this.refundsService.attachLatePaymentSellerTransactions(
              tx,
              payment.orderId,
            );
          }
          transactionPhases.PAYMENT_TX_LEDGER = Date.now() - phaseStartedAt;
          lastCompletedPhase = "PAYMENT_TX_LEDGER";
          return { finalized: true, shouldRunPostCommit: true };
        },
        {
          maxWait: configuredMaxWaitMs,
          timeout: configuredTimeoutMs,
        },
      );

      const transactionElapsedMs = Date.now() - transactionStartedAt;
      const connectionWaitMs = transactionAcquiredAt
        ? transactionAcquiredAt - transactionStartedAt
        : transactionElapsedMs;
      const transactionExecutionMs = transactionAcquiredAt
        ? Date.now() - transactionAcquiredAt
        : 0;
      if (result.finalized) {
        this.logger.log(
          JSON.stringify({
            event: "payment.payos.finalization_transaction_completed",
            requestId: this.databaseObservability?.currentRequestId() ?? null,
            paymentId: payment.id,
            orderId: payment.orderId,
            configuredTimeoutMs,
            configuredMaxWaitMs,
            connectionWaitMs,
            transactionExecutionMs,
            elapsedMs: transactionElapsedMs,
            phases: transactionPhases,
            operationCounts: transactionOperationCounts,
          }),
        );
      }
      if (transactionElapsedMs >= PAYOS_TRANSACTION_WARN_MS) {
        this.logger.warn(
          JSON.stringify({
            event: "payment.payos.finalization_transaction_slow",
            requestId: this.databaseObservability?.currentRequestId() ?? null,
            paymentId: payment.id,
            orderId: payment.orderId,
            configuredTimeoutMs,
            configuredMaxWaitMs,
            connectionWaitMs,
            transactionExecutionMs,
            elapsedMs: transactionElapsedMs,
            lastCompletedPhase,
            phases: transactionPhases,
            operationCounts: transactionOperationCounts,
          }),
        );
      }
      if (result.shouldRunPostCommit) {
        await this.runPayosPostCommit(payment);
      }
    } catch (error) {
      const elapsedMs = transactionStartedAt
        ? Date.now() - transactionStartedAt
        : 0;
      const connectionWaitMs = transactionAcquiredAt
        ? transactionAcquiredAt - transactionStartedAt
        : elapsedMs;
      const transactionExecutionMs = transactionAcquiredAt
        ? Date.now() - transactionAcquiredAt
        : 0;
      this.logger.warn(
        JSON.stringify({
          event: "payment.payos.finalization_transaction_failed",
          requestId: this.databaseObservability?.currentRequestId() ?? null,
          paymentId: payment.id,
          orderId: payment.orderId,
          orderItemCount: payment.order.items.length,
          uniqueSellerCount: new Set(
            payment.order.items.map((item) => item.sellerId),
          ).size,
          configuredTimeoutMs,
          configuredMaxWaitMs,
          connectionWaitMs,
          transactionExecutionMs,
          elapsedMs,
          finalizationElapsedMs: Date.now() - finalizationStartedAt,
          lastCompletedPhase,
          phases: transactionPhases,
          operationCounts: transactionOperationCounts,
          errorCategory:
            this.databaseObservability?.classifyError(error) ?? "db_unknown",
          prismaCode: this.prismaErrorCode(error),
        }),
      );
      throw error;
    }

    for (const issue of couponReconciliationIssues) {
      this.logger.warn(
        JSON.stringify({
          event: "coupon.redemption.late_payment_reconciled",
          paymentId: payment.id,
          ...issue,
        }),
      );
    }
  }

  private async runPayosPostCommit(payment: any) {
    const productIds = Array.from(
      new Set<string>(
        payment.order.items.map(
          (item: { productId: string }) => item.productId,
        ),
      ),
    );
    const tasks: Array<{ event: string; run: () => Promise<unknown> }> = [
      {
        event: "payment.payos.cart_cleanup_failed",
        run: () =>
          this.prisma.cartItem.deleteMany({
            where: {
              cart: { userId: payment.order.userId },
              productId: { in: productIds },
              createdAt: { lte: payment.order.createdAt },
            },
          }),
      },
    ];
    if (this.sellerRankingService) {
      tasks.push({
        event: "payment.payos.ranking_cache_invalidation_failed",
        run: async () => this.sellerRankingService!.invalidateCache(),
      });
    }
    if (this.userNotificationService) {
      tasks.push({
        event: "payment.payos.notification_delivery_failed",
        run: async () => {
          const notifications =
            await this.userNotificationService!.notifyOrderPaid(
              payment.orderId,
              this.prisma,
              {
                id: payment.order.id,
                userId: payment.order.userId,
                orderNumber: payment.order.orderNumber,
                items: payment.order.items.map((item: any) => ({
                  id: item.id,
                  productTitle: item.productTitle,
                  seller: { userId: item.seller.userId },
                })),
              },
            );
          this.userNotificationService!.emitRealtime(notifications);
        },
      });
    }

    await Promise.all(
      tasks.map(async (task) => {
        try {
          await task.run();
        } catch (error) {
          this.logger.warn(
            JSON.stringify({
              event: task.event,
              paymentId: payment.id,
              orderId: payment.orderId,
              errorCategory:
                this.databaseObservability?.classifyError(error) ??
                "db_unknown",
              prismaCode: this.prismaErrorCode(error),
            }),
          );
        }
      }),
    );
  }

  private async storeProviderStatus(
    paymentId: string,
    status: Record<string, unknown>,
    failedReason?: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: { providerData: true, status: true },
    });
    if (!payment || payment.status !== PaymentStatus.pending) return;
    const existing =
      payment.providerData && typeof payment.providerData === "object"
        ? (payment.providerData as Record<string, unknown>)
        : {};
    await this.prisma.payment.updateMany({
      where: { id: paymentId, status: PaymentStatus.pending },
      data: {
        providerData: { ...existing, ...status } as any,
        ...(failedReason ? { failedReason } : {}),
      },
    });
  }

  private async markPayosPaymentFailed(
    paymentId: string,
    reason: string,
    providerStatus: Record<string, unknown>,
    terminalStatus: PaymentStatus,
    releaseCouponReservation = true,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        select: { orderId: true, providerData: true },
      });
      if (!payment) return;
      const existing =
        payment.providerData && typeof payment.providerData === "object"
          ? (payment.providerData as Record<string, unknown>)
          : {};
      const failed = await tx.payment.updateMany({
        where: { id: paymentId, status: PaymentStatus.pending },
        data: {
          intentKey: null,
          status: terminalStatus,
          failedReason: reason,
          providerData: { ...existing, ...providerStatus } as any,
        },
      });
      if (failed.count > 0 && releaseCouponReservation) {
        await this.couponsService.releaseOrderRedemptions(tx, payment.orderId);
      }
    });
  }

  private async claimPayosIntent(order: any, userId: string) {
    const intentKey = `payos:${order.id}`;
    const creatingData = () => ({
      creationState: "creating",
      claimedAt: new Date().toISOString(),
    });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const payment = await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`;
          const currentOrder = await tx.order.findUniqueOrThrow({
            where: { id: order.id },
            select: { status: true },
          });
          if (currentOrder.status !== OrderStatus.pending) {
            throw this.orderNotPayable(order.id, currentOrder.status);
          }
          return tx.payment.create({
            data: {
              orderId: order.id,
              userId,
              intentKey,
              amount: order.total,
              method: PaymentMethod.payos,
              provider: "payos",
              status: PaymentStatus.pending,
              providerData: creatingData(),
            },
          });
        });
        this.logPayosIntent("claimed", order.id, payment.id);
        return { payment, shouldCreateLink: true };
      } catch (error) {
        if (!this.isUniqueConstraintError(error)) throw error;
      }

      const existing = await this.prisma.payment.findUnique({
        where: { intentKey },
      });
      if (
        !existing ||
        existing.orderId !== order.id ||
        existing.userId !== userId
      ) {
        throw new ConflictException(
          "Không thể xác định trạng thái khởi tạo thanh toán. Vui lòng thử lại.",
        );
      }

      if (
        existing.status === PaymentStatus.success ||
        (existing.status === PaymentStatus.pending &&
          existing.checkoutUrl &&
          this.isActivePayosPayment(existing))
      ) {
        this.logPayosIntent("reused", order.id, existing.id);
        return { payment: existing, shouldCreateLink: false };
      }

      if (
        existing.status === PaymentStatus.pending &&
        existing.checkoutUrl &&
        !this.isActivePayosPayment(existing)
      ) {
        const expired = await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`;
          const currentOrder = await tx.order.findUniqueOrThrow({
            where: { id: order.id },
            select: { status: true },
          });
          if (currentOrder.status !== OrderStatus.pending) {
            throw this.orderNotPayable(order.id, currentOrder.status);
          }
          return tx.payment.updateMany({
            where: {
              id: existing.id,
              orderId: order.id,
              intentKey,
              status: PaymentStatus.pending,
            },
            data: {
              intentKey: null,
              status: PaymentStatus.cancelled,
              failedReason: "payOS payment expired",
            },
          });
        });
        if (expired.count === 1) continue;
      }

      if (
        existing.status === PaymentStatus.failed ||
        existing.status === PaymentStatus.cancelled
      ) {
        await this.prisma.payment.updateMany({
          where: {
            id: existing.id,
            intentKey,
            status: existing.status,
          },
          data: { intentKey: null },
        });
        continue;
      }

      const staleBefore = new Date(Date.now() - this.payosIntentLeaseMs());
      const reclaimed = await this.prisma.payment.updateMany({
        where: {
          id: existing.id,
          intentKey,
          status: PaymentStatus.pending,
          checkoutUrl: null,
          updatedAt: { lte: staleBefore },
        },
        data: {
          providerData: creatingData(),
          failedReason: null,
        },
      });
      if (reclaimed.count === 1) {
        const payment = await this.prisma.payment.findUniqueOrThrow({
          where: { id: existing.id },
        });
        this.logPayosIntent("stale_claim_recovered", order.id, payment.id);
        return { payment, shouldCreateLink: true };
      }

      const current = await this.prisma.payment.findUnique({
        where: { intentKey },
      });
      if (
        current?.status === PaymentStatus.success ||
        (current?.status === PaymentStatus.pending &&
          current.checkoutUrl &&
          this.isActivePayosPayment(current))
      ) {
        this.logPayosIntent("reused_after_race", order.id, current.id);
        return { payment: current, shouldCreateLink: false };
      }

      this.logPayosIntent("creation_in_progress", order.id, existing.id);
      throw new ConflictException(
        "Liên kết thanh toán đang được khởi tạo. Vui lòng thử lại sau ít giây.",
      );
    }

    throw new ConflictException(
      "Không thể khởi tạo thanh toán lúc này. Vui lòng thử lại.",
    );
  }

  private isUniqueConstraintError(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    );
  }

  private orderNotPayable(orderId: string, orderStatus: OrderStatus) {
    return new BadRequestException({
      code: ORDER_NOT_PAYABLE_CODE,
      message: "Đơn hàng này không còn đủ điều kiện thanh toán.",
      orderId,
      orderStatus,
    });
  }

  private isPayosPaymentExpired(payment: {
    status: PaymentStatus;
    expiredAt?: Date | string | null;
  }) {
    return (
      payment.status === PaymentStatus.pending &&
      Boolean(payment.expiredAt) &&
      new Date(payment.expiredAt as Date | string).getTime() <= Date.now()
    );
  }

  private activePayosPayment(payments: any[]) {
    return payments.find(
      (payment) =>
        payment.method === PaymentMethod.payos &&
        payment.status === PaymentStatus.pending &&
        Boolean(payment.checkoutUrl) &&
        this.isActivePayosPayment(payment),
    );
  }

  private canRetryPayment(order: any) {
    if (
      (order.payments ?? []).some((payment: any) =>
        this.isExternallyPaidUnfinalized(payment),
      )
    ) {
      return false;
    }
    const couponItems = (order.items ?? []).filter(
      (item: any) => item.couponId,
    );
    if (!couponItems.length) return true;
    const redemptions = new Map<
      string,
      { status: string; expiresAt: Date | string }
    >(
      (order.couponRedemptions ?? []).map((redemption: any) => [
        redemption.orderItemId,
        redemption,
      ]),
    );
    const now = Date.now();
    return couponItems.every((item: any) => {
      const redemption = redemptions.get(item.id);
      if (!redemption) return false;
      if (redemption.status === "consumed") return true;
      return (
        redemption.status === "reserved" &&
        new Date(redemption.expiresAt).getTime() > now
      );
    });
  }

  private isActivePayosPayment(payment: any) {
    return (
      !this.isExternallyPaidUnfinalized(payment) &&
      !this.isPayosPaymentExpired(payment) &&
      !this.isTerminalPayosProviderStatus(payment)
    );
  }

  private isExternallyPaidUnfinalized(payment: any) {
    if (
      payment.method !== PaymentMethod.payos ||
      payment.status === PaymentStatus.success
    ) {
      return false;
    }
    const providerData =
      payment.providerData && typeof payment.providerData === "object"
        ? (payment.providerData as Record<string, unknown>)
        : {};
    return String(providerData.status ?? "").toUpperCase() === "PAID";
  }

  private isTerminalPayosProviderStatus(payment: any) {
    const providerData =
      payment.providerData && typeof payment.providerData === "object"
        ? (payment.providerData as Record<string, unknown>)
        : {};
    const providerStatus =
      typeof providerData.status === "string"
        ? providerData.status.toUpperCase()
        : undefined;
    return ["CANCELLED", "EXPIRED", "FAILED"].includes(providerStatus ?? "");
  }

  private payosIntentLeaseMs() {
    const value = Number(process.env.PAYOS_INTENT_LEASE_SECONDS ?? 300);
    const seconds = Number.isFinite(value) && value > 0 ? value : 300;
    return Math.floor(seconds * 1000);
  }

  private payosTransactionTimeoutMs() {
    return this.boundedInteger(
      process.env.PAYOS_TRANSACTION_TIMEOUT_MS,
      DEFAULT_PAYOS_TRANSACTION_TIMEOUT_MS,
      1_000,
      15_000,
    );
  }

  private payosTransactionMaxWaitMs() {
    return this.boundedInteger(
      process.env.PAYOS_TRANSACTION_MAX_WAIT_MS,
      DEFAULT_PAYOS_TRANSACTION_MAX_WAIT_MS,
      500,
      10_000,
    );
  }

  private boundedInteger(
    raw: string | undefined,
    fallback: number,
    minimum: number,
    maximum: number,
  ) {
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed)) return fallback;
    return Math.min(maximum, Math.max(minimum, parsed));
  }

  private prismaErrorCode(error: unknown) {
    if (!error || typeof error !== "object" || !("code" in error)) return null;
    const code = String((error as { code?: unknown }).code ?? "");
    return /^P\d{4}$/.test(code) ? code : null;
  }

  private logPayosIntent(event: string, orderId: string, paymentId: string) {
    this.logger.log(
      JSON.stringify({
        event: `payment.payos.intent.${event}`,
        orderId,
        paymentId,
      }),
    );
  }

  private generateOrderCode() {
    return Number(`${Date.now()}${Math.floor(Math.random() * 90 + 10)}`);
  }

  private async incrementProductSales(
    tx: Prisma.TransactionClient,
    items: Array<{ productId: string; quantity: number }>,
  ) {
    const increments = new Map<string, number>();
    for (const item of items) {
      increments.set(
        item.productId,
        (increments.get(item.productId) ?? 0) + item.quantity,
      );
    }
    if (!increments.size) return;

    await tx.$executeRaw(Prisma.sql`
      UPDATE products
      SET sales_count = sales_count + CASE id
        ${Prisma.join(
          Array.from(
            increments,
            ([productId, quantity]) =>
              Prisma.sql`WHEN ${productId} THEN ${quantity}`,
          ),
          " ",
        )}
        ELSE 0
      END
      WHERE id IN (${Prisma.join(Array.from(increments.keys()))})
    `);
  }

  private async notifySellerSaleSuccess(orderId: string) {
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
          where: { type: "sale" },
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
      const seller = item.seller;
      const transaction = order.sellerTransactions.find(
        (entry) =>
          entry.orderItemId === item.id && entry.sellerId === item.sellerId,
      );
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
            action: "seller.email.sale_success.sent",
            entityType: "order",
            entityId: order.id,
            metadata: {
              sellerId,
              orderNumber: order.orderNumber,
              itemCount: payload.items.length,
              sellerTransactionIds: payload.transactionIds,
            },
          },
        });
      } catch (error) {
        this.logger.warn(
          `Không thể gửi email thông báo bán hàng cho seller ${sellerId}: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      }
    }
  }
}
