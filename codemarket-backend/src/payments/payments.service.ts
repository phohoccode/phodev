import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, PaymentMethod, PaymentStatus, RoleName } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MockPaymentDto } from './dto/mock-payment.dto';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async payMock(userId: string, dto: MockPaymentDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true },
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException('Order not found');
    }

    if (order.userId !== userId) {
      throw new ForbiddenException('You cannot pay this order');
    }

    if (order.status === OrderStatus.paid) {
      throw new BadRequestException('Order is already paid');
    }

    if (order.status !== OrderStatus.pending && order.status !== OrderStatus.cancelled) {
      throw new BadRequestException('Order cannot be paid');
    }

    const shouldSucceed = dto.shouldSucceed ?? true;
    const paymentStatus = shouldSucceed ? PaymentStatus.success : PaymentStatus.failed;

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
          failedReason: shouldSucceed ? null : 'Mock payment failed',
          providerData: {
            gateway: 'mock',
            shouldSucceed,
          },
        },
      });

      if (shouldSucceed) {
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: OrderStatus.paid,
            paidAt: new Date(),
          },
        });

        await Promise.all(
          order.items.map((item) =>
            tx.product.update({
              where: { id: item.productId },
              data: { salesCount: { increment: item.quantity } },
            }),
          ),
        );
      }

      return payment;
    });

    return this.serializePayment(result);
  }

  async findOne(userId: string, role: RoleName, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { order: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (role !== RoleName.admin && payment.userId !== userId) {
      throw new ForbiddenException('You cannot access this payment');
    }

    return this.serializePayment(payment);
  }

  async findByOrder(userId: string, role: RoleName, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { userId: true },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (role !== RoleName.admin && order.userId !== userId) {
      throw new ForbiddenException('You cannot access these payments');
    }

    const payments = await this.prisma.payment.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
    });

    return payments.map((payment) => this.serializePayment(payment));
  }

  private serializePayment(payment: any) {
    return {
      ...payment,
      amount: Number(payment.amount),
    };
  }
}
