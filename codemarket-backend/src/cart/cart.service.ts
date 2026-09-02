import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { CouponsService } from '../coupons/coupons.service';

export const CART_ITEM_LIMIT = 50;

const cartInclude = {
  items: {
    include: {
      coupon: true,
      product: {
        select: {
          id: true,
          title: true,
          slug: true,
          price: true,
          status: true,
          deletedAt: true,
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
  ) {}

  async getCart(userId: string) {
    await this.couponsService.expireReservations();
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
      select: {
        id: true,
        price: true,
        seller: { select: { userId: true } },
      },
    });

    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại hoặc hiện không khả dụng.');
    }

    if (product.seller.userId === userId) {
      throw new BadRequestException(
        'Bạn không thể mua sản phẩm của chính mình.',
      );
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
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM carts WHERE id = ${cart.id} FOR UPDATE`;
        const itemCount = await tx.cartItem.count({ where: { cartId: cart.id } });
        if (itemCount >= CART_ITEM_LIMIT) {
          throw new BadRequestException(
            `Giỏ hàng chỉ có thể chứa tối đa ${CART_ITEM_LIMIT} sản phẩm.`,
          );
        }
        await tx.cartItem.create({
          data: {
            cartId: cart.id,
            productId: product.id,
            price: product.price,
          },
        });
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

  async applyCoupon(userId: string, itemId: string, code: string) {
    await this.couponsService.expireReservations();
    const cart = await this.getOrCreateCart(userId);
    const item = cart.items.find((cartItem) => cartItem.id === itemId);
    if (!item) throw new NotFoundException('Không tìm thấy sản phẩm trong giỏ hàng.');
    if (
      item.product.status !== ProductStatus.approved ||
      Boolean(item.product.deletedAt)
    ) {
      throw new NotFoundException('Sản phẩm không còn khả dụng.');
    }

    const validated = await this.couponsService.validateForProduct(this.prisma, {
      productId: item.productId,
      productPrice: Number(item.product.price),
      userId,
      code,
    });
    await this.prisma.cartItem.update({
      where: { id: item.id },
      data: { couponId: validated.coupon.id },
    });
    return this.getCart(userId);
  }

  async removeCoupon(userId: string, itemId: string) {
    const cart = await this.getOrCreateCart(userId);
    const updated = await this.prisma.cartItem.updateMany({
      where: { id: itemId, cartId: cart.id },
      data: { couponId: null },
    });
    if (updated.count === 0) {
      throw new NotFoundException('Không tìm thấy sản phẩm trong giỏ hàng.');
    }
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
      const productPrice = Number(item.product.price);
      let discountAmount = 0;
      let couponError: string | null = null;
      if (item.coupon) {
        couponError =
          item.coupon.productId !== item.productId
            ? 'Mã giảm giá không áp dụng cho sản phẩm này.'
            : this.couponsService.availabilityError(item.coupon);
        if (!couponError) {
          const pricing = this.couponsService.calculatePricing(
            item.coupon,
            productPrice,
          );
          couponError = pricing.error;
          discountAmount = pricing.discountAmount;
        }
      }

      return {
        id: item.id,
        productId: item.productId,
        price: productPrice,
        originalPrice: productPrice,
        discountAmount,
        lineTotal: productPrice - discountAmount,
        coupon: item.coupon
          ? this.couponsService.serializeCoupon(item.coupon)
          : null,
        couponError,
        product: {
          ...item.product,
          price: productPrice,
          thumbnailUrl: item.product.images[0]?.url ?? null,
          images: undefined,
        },
      };
    });

    const subtotal = items.reduce((sum, item) => sum + item.originalPrice, 0);
    const discountTotal = items.reduce(
      (sum, item) => sum + item.discountAmount,
      0,
    );
    return {
      id: cart.id,
      userId: cart.userId,
      items,
      itemCount: items.length,
      maxItems: CART_ITEM_LIMIT,
      subtotal,
      discountTotal,
      total: subtotal - discountTotal,
      updatedAt: cart.updatedAt,
    };
  }
}
