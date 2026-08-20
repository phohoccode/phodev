import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleName,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../auth/mail.service";
import { WalletService } from "../wallet/wallet.service";
import { CreatePayosPaymentDto } from "./dto/create-payos-payment.dto";
import { MockPaymentDto } from "./dto/mock-payment.dto";
import { PayosService } from "./payos.service";
import { CouponsService } from "../coupons/coupons.service";

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payosService: PayosService,
    private readonly walletService: WalletService,
    private readonly mailService: MailService,
    private readonly couponsService: CouponsService,
  ) {}

  async payMock(userId: string, dto: MockPaymentDto) {
    await this.couponsService.expireReservations();
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true },
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException("Order not found");
    }

    if (order.userId !== userId) {
      throw new ForbiddenException("You cannot pay this order");
    }

    if (order.status === OrderStatus.paid) {
      throw new BadRequestException("Order is already paid");
    }

    if (
      order.status !== OrderStatus.pending &&
      order.status !== OrderStatus.cancelled
    ) {
      throw new BadRequestException("Order cannot be paid");
    }
    if (
      order.status === OrderStatus.cancelled &&
      order.items.some((item) => item.couponId)
    ) {
      throw new BadRequestException(
        "Mã giảm giá của đơn hàng đã hết thời gian giữ chỗ. Vui lòng tạo đơn hàng mới.",
      );
    }

    const shouldSucceed = dto.shouldSucceed ?? true;
    const paymentStatus = shouldSucceed
      ? PaymentStatus.success
      : PaymentStatus.failed;

    const result = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          userId,
          amount: order.total,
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
        const updatedOrder = await tx.order.updateMany({
          where: {
            id: order.id,
            status: { in: [OrderStatus.pending, OrderStatus.cancelled] },
          },
          data: {
            status: OrderStatus.paid,
            paidAt: new Date(),
          },
        });
        if (updatedOrder.count !== 1) {
          throw new BadRequestException("Order is already paid");
        }

        await this.couponsService.consumeOrderRedemptions(tx, order.id);

        await Promise.all(
          order.items.map((item) =>
            tx.product.update({
              where: { id: item.productId },
              data: { salesCount: { increment: item.quantity } },
            }),
          ),
        );

        await this.walletService.recordPayosSale(tx, payment.id, order.id, {
          source: "mock_payment",
          transactionId: payment.transactionId,
        });

        await tx.cartItem.deleteMany({
          where: { cart: { userId: order.userId } },
        });
      } else {
        await this.couponsService.releaseOrderRedemptions(tx, order.id);
      }

      return payment;
    });

    if (shouldSucceed) {
      await this.notifySellerSaleSuccess(order.id);
    }

    return this.serializePayment(result);
  }

  async findOne(userId: string, role: RoleName, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { order: true },
    });

    if (!payment) {
      throw new NotFoundException("Payment not found");
    }

    if (role !== RoleName.admin && payment.userId !== userId) {
      throw new ForbiddenException("You cannot access this payment");
    }

    return this.serializePayment(payment);
  }

  async findByOrder(userId: string, role: RoleName, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { userId: true },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    if (role !== RoleName.admin && order.userId !== userId) {
      throw new ForbiddenException("You cannot access these payments");
    }

    const payments = await this.prisma.payment.findMany({
      where: { orderId },
      orderBy: { createdAt: "desc" },
    });

    return payments.map((payment) => this.serializePayment(payment));
  }

  async createPayosPayment(userId: string, dto: CreatePayosPaymentDto) {
    await this.couponsService.expireReservations();
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true, payments: { orderBy: { createdAt: "desc" } } },
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException("Order not found");
    }

    if (order.userId !== userId) {
      throw new ForbiddenException("You cannot pay this order");
    }

    if (order.status === OrderStatus.paid) {
      const payment = order.payments.find(
        (item) => item.method === PaymentMethod.payos,
      );
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        payment: payment ? this.serializePayment(payment) : null,
      };
    }

    if (order.status !== OrderStatus.pending) {
      throw new BadRequestException("Order cannot be paid");
    }

    await this.prisma.$transaction((tx) =>
      this.couponsService.assertOrderReservations(tx, order.id),
    );

    const existingPayment = order.payments.find(
      (payment) =>
        payment.method === PaymentMethod.payos &&
        payment.status === PaymentStatus.pending &&
        payment.checkoutUrl,
    );

    if (existingPayment) {
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        payment: this.serializePayment(existingPayment),
      };
    }

    const amount = Math.round(Number(order.total));
    if (amount <= 0) {
      throw new BadRequestException("Invalid order amount");
    }

    const orderCode = this.generateOrderCode();
    const paymentLink = await this.payosService.createPaymentLink({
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

    const payment = await this.prisma.payment.create({
      data: {
        orderId: order.id,
        userId,
        amount: order.total,
        method: PaymentMethod.payos,
        provider: "payos",
        status: PaymentStatus.pending,
        orderCode: String(paymentLink.orderCode),
        checkoutUrl: paymentLink.checkoutUrl,
        qrCode: paymentLink.qrCode,
        expiredAt: paymentLink.expiredAt
          ? new Date(paymentLink.expiredAt * 1000)
          : null,
        providerTransactionId: paymentLink.paymentLinkId,
        providerData: paymentLink as any,
      },
    });

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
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
      include: { order: { include: { items: true } } },
    });

    if (!payment) {
      return { success: true, message: "Payment not found, ignoring webhook" };
    }

    const amountMatched = Math.round(Number(payment.amount)) === data.amount;
    if (!amountMatched) {
      throw new BadRequestException("Payment amount does not match");
    }

    const webhookSnapshot = {
      orderCode,
      code: data.code,
      desc: data.desc,
      amount: data.amount,
      reference: data.reference,
      paymentLinkId: data.paymentLinkId,
    };

    if (payment.order.status === OrderStatus.paid) {
      if (payment.status === PaymentStatus.success) {
        await this.prisma.cartItem.deleteMany({
          where: { cart: { userId: payment.order.userId } },
        });
      }
      return { success: true };
    }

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

    let paidOrderId: string | null = null;
    let couponReconciliationIssues: Awaited<
      ReturnType<CouponsService["reconcilePaidOrderRedemptions"]>
    > = [];

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.success,
          transactionId: data.reference,
          providerTransactionId: data.paymentLinkId,
          paidAt: new Date(),
          rawWebhook: webhookSnapshot,
        },
      });

      const updatedOrder = await tx.order.updateMany({
        where: { id: payment.orderId, status: { not: OrderStatus.paid } },
        data: { status: OrderStatus.paid, paidAt: new Date() },
      });

      if (updatedOrder.count > 0) {
        paidOrderId = payment.orderId;
        couponReconciliationIssues =
          await this.couponsService.reconcilePaidOrderRedemptions(
            tx,
            payment.orderId,
          );
        await Promise.all(
          payment.order.items.map((item) =>
            tx.product.update({
              where: { id: item.productId },
              data: { salesCount: { increment: item.quantity } },
            }),
          ),
        );
        await this.walletService.recordPayosSale(
          tx,
          payment.id,
          payment.orderId,
          {
            source: "payos_webhook",
            orderCode,
            reference: data.reference,
            paymentLinkId: data.paymentLinkId,
          },
        );
        await tx.cartItem.deleteMany({
          where: { cart: { userId: payment.order.userId } },
        });
      }
    });

    for (const issue of couponReconciliationIssues) {
      this.logger.warn(
        JSON.stringify({
          event: "coupon.redemption.late_payment_reconciled",
          paymentId: payment.id,
          ...issue,
        }),
      );
    }

    if (paidOrderId) {
      void this.notifySellerSaleSuccess(paidOrderId).catch((error) => {
        this.logger.warn(
          `Đã xảy ra lỗi khi gửi email thông báo bán hàng sau khi nhận webhook Payos cho đơn hàng ${paidOrderId}: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      });
    }

    return { success: true };
  }

  async getOrderPaymentStatus(userId: string, role: RoleName, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: "desc" } } },
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException("Order not found");
    }

    if (role !== RoleName.admin && order.userId !== userId) {
      throw new ForbiddenException("You cannot access this order");
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paidAt: order.paidAt,
      total: Number(order.total),
      payment: order.payments[0]
        ? this.serializePayment(order.payments[0])
        : null,
    };
  }

  private serializePayment(payment: any) {
    return {
      ...payment,
      amount: Number(payment.amount),
    };
  }

  private generateOrderCode() {
    return Number(`${Date.now()}${Math.floor(Math.random() * 90 + 10)}`);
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
