import { ForbiddenException, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { OrderStatus, Prisma, ProductStatus, RoleName } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CouponsService } from '../coupons/coupons.service';
import { CreateOrderDto } from './dto/create-order.dto';

const orderInclude = {
  items: {
    include: {
      product: {
        select: {
          id: true,
          title: true,
          slug: true,
          price: true,
          category: { select: { id: true, name: true, slug: true } },
          files: {
            where: { isActive: true, deletedAt: null },
            select: { id: true, originalName: true, fileExt: true, size: true, version: true },
          },
        },
      },
      seller: { select: { id: true, shopName: true, slug: true, userId: true } },
    },
  },
  payments: {
    orderBy: { createdAt: 'desc' as const },
  },
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
  ) {}

  async createFromCart(userId: string, _dto: CreateOrderDto) {
    await this.couponsService.releaseExpiredReservations();
    const orderId = await this.prisma.$transaction(
      async (tx) => {
        const cart = await tx.cart.findUnique({
          where: { userId },
          include: {
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    title: true,
                    slug: true,
                    price: true,
                    sellerId: true,
                    status: true,
                    deletedAt: true,
                  },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });

        if (!cart || cart.items.length === 0) {
          throw new BadRequestException('Giỏ hàng đang trống.');
        }
        const invalidItem = cart.items.find(
          (item) =>
            item.product.deletedAt ||
            item.product.status !== ProductStatus.approved,
        );
        if (invalidItem) {
          throw new BadRequestException('Giỏ hàng có sản phẩm không còn khả dụng.');
        }

        const prepared: Array<{
          item: (typeof cart.items)[number];
          originalPrice: number;
          discountAmount: number;
          finalPrice: number;
          coupon: Awaited<
            ReturnType<CouponsService['validateForProduct']>
          >['coupon'] | null;
        }> = [];

        for (const item of cart.items) {
          const originalPrice = Math.round(Number(item.product.price));
          if (!item.couponId) {
            prepared.push({
              item,
              originalPrice,
              discountAmount: 0,
              finalPrice: originalPrice,
              coupon: null,
            });
            continue;
          }
          const validated = await this.couponsService.validateForProduct(tx, {
            productId: item.productId,
            productPrice: originalPrice,
            userId,
            couponId: item.couponId,
          });
          prepared.push({ item, originalPrice, ...validated });
        }

        const subtotal = prepared.reduce(
          (sum, entry) => sum + entry.originalPrice,
          0,
        );
        const discountTotal = prepared.reduce(
          (sum, entry) => sum + entry.discountAmount,
          0,
        );
        const total = subtotal - discountTotal;
        if (total <= 0) {
          throw new BadRequestException('Tổng thanh toán phải lớn hơn 0đ.');
        }

        const order = await tx.order.create({
          data: {
            userId,
            orderNumber: this.generateOrderNumber(),
            status: OrderStatus.pending,
            subtotal,
            discountTotal,
            total,
            items: {
              create: prepared.map((entry) => ({
                productId: entry.item.product.id,
                sellerId: entry.item.product.sellerId,
                productTitle: entry.item.product.title,
                productSlug: entry.item.product.slug,
                unitPrice: entry.originalPrice,
                quantity: 1,
                discountAmount: entry.discountAmount,
                totalPrice: entry.finalPrice,
                couponId: entry.coupon?.id,
                couponCode: entry.coupon?.code,
                couponType: entry.coupon?.type,
                couponValue: entry.coupon?.value,
              })),
            },
          },
          include: { items: true },
        });

        const expiresAt = new Date(
          Date.now() + this.couponReservationMinutes() * 60 * 1000,
        );
        for (const entry of prepared) {
          if (!entry.coupon) continue;
          const orderItem = order.items.find(
            (item) => item.productId === entry.item.productId,
          );
          if (!orderItem) {
            throw new BadRequestException('Không thể tạo chi tiết đơn hàng.');
          }
          await this.couponsService.reserveValidatedCoupon(tx, {
            couponId: entry.coupon.id,
            userId,
            orderId: order.id,
            orderItemId: orderItem.id,
            discountAmount: entry.discountAmount,
            expiresAt,
            perUserLimit: entry.coupon.perUserLimit,
          });
        }
        return order.id;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5_000,
        timeout: 15_000,
      },
    );

    return this.findOne(userId, RoleName.user, orderId);
  }

  async findUserOrders(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId, deletedAt: null },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((order) => this.serializeOrder(order));
  }

  async findAllAdmin() {
    const orders = await this.prisma.order.findMany({
      where: { deletedAt: null },
      include: {
        ...orderInclude,
        user: { select: { id: true, email: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((order) => this.serializeOrder(order));
  }

  async findSellerOrders(userId: string) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!seller) {
      throw new NotFoundException('Seller profile not found');
    }

    const orders = await this.prisma.order.findMany({
      where: {
        deletedAt: null,
        items: { some: { sellerId: seller.id } },
      },
      include: {
        ...orderInclude,
        items: {
          where: { sellerId: seller.id },
          include: {
            product: {
              select: {
                id: true,
                title: true,
                slug: true,
                price: true,
                category: { select: { id: true, name: true, slug: true } },
                files: {
                  where: { isActive: true, deletedAt: null },
                  select: { id: true, originalName: true, fileExt: true, size: true, version: true },
                },
              },
            },
            seller: { select: { id: true, shopName: true, slug: true, userId: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((order) => this.serializeOrder(order));
  }

  async findOne(userId: string, role: RoleName, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException('Order not found');
    }

    if (role === RoleName.admin || order.userId === userId) {
      return this.serializeOrder(order);
    }

    if (role === RoleName.seller) {
      const seller = await this.prisma.sellerProfile.findUnique({
        where: { userId },
        select: { id: true },
      });

      if (seller && order.items.some((item) => item.sellerId === seller.id)) {
        return this.serializeOrder({
          ...order,
          items: order.items.filter((item) => item.sellerId === seller.id),
        });
      }
    }

    throw new ForbiddenException('You cannot access this order');
  }

  private serializeOrder(order: any) {
    const items = order.items.map((item: any) => ({
      id: item.id,
      productId: item.productId,
      sellerId: item.sellerId,
      productTitle: item.productTitle,
      productSlug: item.productSlug,
      unitPrice: Number(item.unitPrice),
      quantity: item.quantity,
      totalPrice: Number(item.totalPrice),
      discountAmount: Number(item.discountAmount ?? 0),
      couponId: item.couponId,
      couponCode: item.couponCode,
      couponType: item.couponType,
      couponValue:
        item.couponValue === null || item.couponValue === undefined
          ? null
          : Number(item.couponValue),
      product: item.product
        ? {
            ...item.product,
            price: Number(item.product.price),
          }
        : null,
      seller: item.seller,
    }));

    return {
      id: order.id,
      userId: order.userId,
      orderNumber: order.orderNumber,
      status: order.status,
      subtotal: Number(order.subtotal),
      discountTotal: Number(order.discountTotal),
      total: Number(order.total),
      paidAt: order.paidAt,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      items,
      payments: order.payments?.map((payment: any) => ({
        ...payment,
        amount: Number(payment.amount),
      })) ?? [],
      user: order.user,
    };
  }

  private generateOrderNumber() {
    return `CM-${Date.now()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
  }

  private couponReservationMinutes() {
    const value = Number(process.env.COUPON_RESERVATION_MINUTES ?? 15);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 15;
  }
}
