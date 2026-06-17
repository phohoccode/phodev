import { Injectable, NotFoundException } from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

const cartInclude = {
  items: {
    include: {
      product: {
        select: {
          id: true,
          title: true,
          slug: true,
          price: true,
          status: true,
          category: { select: { id: true, name: true, slug: true } },
          seller: { select: { id: true, shopName: true, slug: true } },
          images: {
            select: { url: true },
            orderBy: [{ isThumbnail: 'desc' as const }, { sortOrder: 'asc' as const }],
            take: 1,
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    return this.serializeCart(cart);
  }

  async addItem(userId: string, dto: AddCartItemDto) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: dto.productId,
        deletedAt: null,
        status: ProductStatus.approved,
      },
      select: { id: true, price: true },
    });

    if (!product) {
      throw new NotFoundException('Product not found or not available');
    }

    const cart = await this.getOrCreateCart(userId);

    await this.prisma.cartItem.upsert({
      where: {
        cartId_productId: {
          cartId: cart.id,
          productId: product.id,
        },
      },
      create: {
        cartId: cart.id,
        productId: product.id,
        quantity: dto.quantity ?? 1,
        price: product.price,
      },
      update: {
        quantity: { increment: dto.quantity ?? 1 },
        price: product.price,
      },
    });

    return this.getCart(userId);
  }

  async updateItem(userId: string, itemId: string, dto: UpdateCartItemDto) {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
    });

    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    await this.prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity: dto.quantity },
    });

    return this.getCart(userId);
  }

  async removeItem(userId: string, itemId: string) {
    const cart = await this.getOrCreateCart(userId);

    await this.prisma.cartItem.deleteMany({
      where: { id: itemId, cartId: cart.id },
    });

    return this.getCart(userId);
  }

  async clearCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    return this.getCart(userId);
  }

  private async getOrCreateCart(userId: string) {
    const existingCart = await this.prisma.cart.findUnique({
      where: { userId },
      include: cartInclude,
    });

    if (existingCart) {
      return existingCart;
    }

    return this.prisma.cart.create({
      data: { userId },
      include: cartInclude,
    });
  }

  private serializeCart(cart: Awaited<ReturnType<CartService['getOrCreateCart']>>) {
    const items = cart.items.map((item) => {
      const price = Number(item.price);
      const productPrice = Number(item.product.price);
      const lineTotal = price * item.quantity;

      return {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        price,
        lineTotal,
        product: {
          ...item.product,
          price: productPrice,
          thumbnailUrl: item.product.images[0]?.url ?? null,
          images: undefined,
        },
      };
    });

    return {
      id: cart.id,
      userId: cart.userId,
      items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal: items.reduce((sum, item) => sum + item.lineTotal, 0),
      updatedAt: cart.updatedAt,
    };
  }
}
