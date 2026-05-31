import { ForbiddenException, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { OrderStatus, ProductStatus, RoleName } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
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
  constructor(private readonly prisma: PrismaService) {}

  async createFromCart(userId: string, _dto: CreateOrderDto) {
    const cart = await this.prisma.cart.findUnique({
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
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Cart is empty');
    }

    const invalidItem = cart.items.find(
      (item) =>
        item.product.deletedAt ||
        item.product.status !== ProductStatus.approved,
    );
    if (invalidItem) {
      throw new BadRequestException('Cart contains unavailable product');
    }

    const subtotal = cart.items.reduce(
      (sum, item) => sum + Number(item.product.price) * item.quantity,
      0,
    );
    const discountTotal = 0;
    const total = subtotal - discountTotal;

    const order = await this.prisma.$transaction(async (tx) => {
      const createdOrder = await tx.order.create({
        data: {
          userId,
          orderNumber: this.generateOrderNumber(),
          status: OrderStatus.pending,
          subtotal,
          discountTotal,
          total,
          items: {
            create: cart.items.map((item) => ({
              productId: item.product.id,
              sellerId: item.product.sellerId,
              productTitle: item.product.title,
              productSlug: item.product.slug,
              unitPrice: item.product.price,
              quantity: item.quantity,
              totalPrice: Number(item.product.price) * item.quantity,
            })),
          },
        },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return createdOrder;
    });

    return this.findOne(userId, RoleName.user, order.id);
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
}
