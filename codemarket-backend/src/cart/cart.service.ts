import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';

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

    const existingItem = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productId: {
          cartId: cart.id,
          productId: product.id,
        },
      },
      select: { id: true },
    });

    if (existingItem) {
      throw new ConflictException('Sản phẩm đã có trong giỏ hàng');
    }

    try {
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          price: product.price,
        },
      });
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Sản phẩm đã có trong giỏ hàng');
      }
      throw error;
    }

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

      return {
        id: item.id,
        productId: item.productId,
        price,
        lineTotal: price,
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
      itemCount: items.length,
      subtotal: items.reduce((sum, item) => sum + item.lineTotal, 0),
      updatedAt: cart.updatedAt,
    };
  }
}
