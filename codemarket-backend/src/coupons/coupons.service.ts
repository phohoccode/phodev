import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  CouponRedemptionStatus,
  CouponType,
  OrderStatus,
  Prisma,
  ProductStatus,
} from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductCouponDto } from './dto/create-product-coupon.dto';
import { UpdateProductCouponDto } from './dto/update-product-coupon.dto';

type DbClient = PrismaService | Prisma.TransactionClient;
const MAX_DECIMAL_12_2 = 9_999_999_999.99;

interface CouponPricingInput {
  type: CouponType;
  value: unknown;
  minOrderAmount?: unknown | null;
  maxDiscount?: unknown | null;
}

export interface CouponPaidReconciliationIssue {
  orderId: string;
  couponId: string;
  redemptionId: string | null;
  previousStatus: CouponRedemptionStatus | 'missing';
  resultingStatus: CouponRedemptionStatus | 'missing';
  expiresAt: Date | null;
  observedAt: Date;
}

interface ExpireReservationOptions {
  couponId?: string;
  orderId?: string;
  batchSize?: number;
}

@Injectable()
export class CouponsService {
  private readonly logger = new Logger(CouponsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listSellerCoupons(userId: string, productId: string) {
    await this.expireReservations();
    await this.requireOwnedProduct(userId, productId);
    const coupons = await this.prisma.coupon.findMany({
      where: { productId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return coupons.map((coupon) => this.serializeCoupon(coupon));
  }

  async createSellerCoupon(
    userId: string,
    productId: string,
    dto: CreateProductCouponDto,
  ) {
    const product = await this.requireOwnedProduct(userId, productId);
    const data = this.prepareCouponData(dto, Number(product.price));

    try {
      const coupon = await this.prisma.coupon.create({
        data: { ...data, productId },
      });
      return this.serializeCoupon(coupon);
    } catch (error) {
      this.rethrowCouponConflict(error);
    }
  }

  async updateSellerCoupon(
    userId: string,
    productId: string,
    couponId: string,
    dto: UpdateProductCouponDto,
  ) {
    await this.expireReservations();
    const product = await this.requireOwnedProduct(userId, productId);
    const existing = await this.prisma.coupon.findFirst({
      where: { id: couponId, productId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy mã giảm giá.');

    const candidate = {
      code: dto.code ?? existing.code,
      type: dto.type ?? existing.type,
      value: dto.value ?? Number(existing.value),
      minOrderAmount:
        dto.minOrderAmount === undefined
          ? existing.minOrderAmount === null
            ? null
            : Number(existing.minOrderAmount)
          : dto.minOrderAmount,
      maxDiscount:
        dto.maxDiscount === undefined
          ? existing.maxDiscount === null
            ? null
            : Number(existing.maxDiscount)
          : dto.maxDiscount,
      usageLimit: dto.usageLimit ?? existing.usageLimit ?? 1,
      perUserLimit: dto.perUserLimit ?? existing.perUserLimit,
      startsAt:
        dto.startsAt === undefined
          ? existing.startsAt?.toISOString()
          : dto.startsAt ?? undefined,
      endsAt:
        dto.endsAt === undefined
          ? existing.endsAt?.toISOString()
          : dto.endsAt ?? undefined,
      isActive: dto.isActive ?? existing.isActive,
      isPublic: dto.isPublic ?? existing.isPublic,
    } satisfies CreateProductCouponDto;
    const data = this.prepareCouponData(candidate, Number(product.price));

    if (data.usageLimit < existing.usedCount + existing.reservedCount) {
      throw new BadRequestException(
        'Giới hạn sử dụng không được nhỏ hơn tổng số lượt đã dùng và đang giữ chỗ.',
      );
    }

    if (data.perUserLimit < existing.perUserLimit) {
      const usages = await this.prisma.couponUserUsage.findMany({
        where: { couponId },
        select: { usedCount: true, reservedCount: true },
      });
      if (
        usages.some(
          (usage) => usage.usedCount + usage.reservedCount > data.perUserLimit,
        )
      ) {
        throw new BadRequestException(
          'Giới hạn mỗi tài khoản thấp hơn số lượt đã dùng hoặc đang giữ chỗ.',
        );
      }
    }

    try {
      const coupon = await this.prisma.coupon.update({
        where: { id: couponId },
        data,
      });
      return this.serializeCoupon(coupon);
    } catch (error) {
      this.rethrowCouponConflict(error);
    }
  }

  async disableSellerCoupon(
    userId: string,
    productId: string,
    couponId: string,
  ) {
    await this.requireOwnedProduct(userId, productId);
    const updated = await this.prisma.coupon.updateMany({
      where: { id: couponId, productId, deletedAt: null },
      data: { isActive: false },
    });
    if (updated.count === 0) {
      throw new NotFoundException('Không tìm thấy mã giảm giá.');
    }
    const coupon = await this.prisma.coupon.findUniqueOrThrow({
      where: { id: couponId },
    });
    return this.serializeCoupon(coupon);
  }

  prepareCouponData(dto: CreateProductCouponDto, productPrice: number) {
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    const value = Number(dto.value);
    const minOrderAmount =
      dto.minOrderAmount === null || dto.minOrderAmount === undefined
        ? null
        : Number(dto.minOrderAmount) === 0
          ? null
          : Number(dto.minOrderAmount);
    const maxDiscount =
      dto.maxDiscount === null || dto.maxDiscount === undefined
        ? null
        : Number(dto.maxDiscount);
    const usageLimit = Number(dto.usageLimit);
    const perUserLimit = Number(dto.perUserLimit ?? 1);

    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new BadRequestException('Ngày hết hạn phải sau ngày bắt đầu.');
    }
    if (!Number.isFinite(value) || value <= 0) {
      throw new BadRequestException('Mức giảm phải lớn hơn 0.');
    }
    if (
      minOrderAmount !== null &&
      (!Number.isFinite(minOrderAmount) ||
        minOrderAmount < 0 ||
        minOrderAmount > MAX_DECIMAL_12_2)
    ) {
      throw new BadRequestException('Giá trị đơn hàng tối thiểu không hợp lệ.');
    }
    if (
      maxDiscount !== null &&
      (!Number.isFinite(maxDiscount) ||
        maxDiscount <= 0 ||
        maxDiscount > MAX_DECIMAL_12_2)
    ) {
      throw new BadRequestException('Mức giảm tối đa không hợp lệ.');
    }
    if (!Number.isInteger(usageLimit) || usageLimit < 1) {
      throw new BadRequestException('Giới hạn sử dụng phải ít nhất 1.');
    }
    if (!Number.isInteger(perUserLimit) || perUserLimit < 1) {
      throw new BadRequestException('Giới hạn mỗi tài khoản phải ít nhất 1.');
    }
    if (perUserLimit > usageLimit) {
      throw new BadRequestException(
        'Giới hạn mỗi tài khoản không được vượt quá giới hạn sử dụng.',
      );
    }
    if (dto.type === CouponType.percent && value >= 100) {
      throw new BadRequestException('Mức giảm phần trăm phải nhỏ hơn 100%.');
    }
    if (dto.type === CouponType.fixed && value >= productPrice) {
      throw new BadRequestException(
        'Mức giảm cố định phải nhỏ hơn giá sản phẩm.',
      );
    }
    if (dto.type === CouponType.fixed && maxDiscount !== null) {
      throw new BadRequestException(
        'Mức giảm tối đa chỉ áp dụng cho mã giảm theo phần trăm.',
      );
    }

    const pricing = this.calculatePricing(
      { type: dto.type, value, maxDiscount },
      productPrice,
    );
    if (pricing.error) throw new BadRequestException(pricing.error);

    return {
      code: dto.code.trim().toUpperCase(),
      type: dto.type,
      value,
      minOrderAmount,
      maxDiscount,
      usageLimit,
      perUserLimit,
      startsAt,
      endsAt,
      isActive: dto.isActive ?? true,
      isPublic: dto.isPublic ?? true,
    };
  }

  calculatePricing(coupon: CouponPricingInput, productPrice: number) {
    if (!Number.isFinite(productPrice) || productPrice <= 0) {
      return {
        discountAmount: 0,
        finalPrice: productPrice,
        error: 'Giá sản phẩm hiện tại không hợp lệ.',
      };
    }

    const value = Number(coupon.value);
    const minOrderAmount =
      coupon.minOrderAmount === null || coupon.minOrderAmount === undefined
        ? null
        : Number(coupon.minOrderAmount);
    const maxDiscount =
      coupon.maxDiscount === null || coupon.maxDiscount === undefined
        ? null
        : Number(coupon.maxDiscount);

    if (minOrderAmount !== null && productPrice < minOrderAmount) {
      return {
        discountAmount: 0,
        finalPrice: productPrice,
        error: `Giá sản phẩm tối thiểu để sử dụng mã này là ${Math.round(minOrderAmount).toLocaleString('vi-VN')} ₫.`,
      };
    }
    if (coupon.type === CouponType.fixed && maxDiscount !== null) {
      return {
        discountAmount: 0,
        finalPrice: productPrice,
        error: 'Mức giảm tối đa chỉ áp dụng cho mã giảm theo phần trăm.',
      };
    }

    const raw =
      coupon.type === CouponType.percent ? (productPrice * value) / 100 : value;
    const capped =
      coupon.type === CouponType.percent && maxDiscount !== null
        ? Math.min(raw, maxDiscount)
        : raw;
    const discountAmount = Math.round(capped);
    if (!Number.isFinite(discountAmount) || discountAmount <= 0) {
      return {
        discountAmount: 0,
        finalPrice: productPrice,
        error: 'Mức giảm phải lớn hơn 0 ₫ sau khi làm tròn.',
      };
    }
    if (discountAmount >= productPrice) {
      return {
        discountAmount: 0,
        finalPrice: productPrice,
        error: 'Mã giảm giá không còn phù hợp với giá hiện tại của sản phẩm.',
      };
    }
    return {
      discountAmount,
      finalPrice: productPrice - discountAmount,
      error: null,
    };
  }

  async validateForProduct(
    client: DbClient,
    params: {
      productId: string;
      productPrice: number;
      userId: string;
      code?: string;
      couponId?: string;
    },
  ) {
    const normalizedCode = params.code?.trim().toUpperCase();
    let coupon = await client.coupon.findFirst({
      where: {
        productId: params.productId,
        deletedAt: null,
        ...(params.couponId ? { id: params.couponId } : {}),
        ...(normalizedCode ? { code: normalizedCode } : {}),
      },
    });

    if (!coupon) {
      if (normalizedCode) {
        const sameCode = await client.coupon.findFirst({
          where: { code: normalizedCode, deletedAt: null, productId: { not: null } },
          select: { id: true },
        });
        if (sameCode) {
          throw new BadRequestException(
            'Mã giảm giá không áp dụng cho sản phẩm này.',
          );
        }
      }
      throw new NotFoundException('Mã giảm giá không tồn tại.');
    }

    await this.expireCouponReservations(client, coupon.id);
    coupon = await client.coupon.findFirst({
      where: {
        id: coupon.id,
        productId: params.productId,
        deletedAt: null,
      },
    });
    if (!coupon) throw new NotFoundException('Mã giảm giá không tồn tại.');

    const availabilityError = this.availabilityError(coupon);
    if (availabilityError) throw new BadRequestException(availabilityError);

    const usage = await client.couponUserUsage.findUnique({
      where: {
        couponId_userId: { couponId: coupon.id, userId: params.userId },
      },
    });
    if (
      usage &&
      usage.usedCount + usage.reservedCount >= coupon.perUserLimit
    ) {
      throw new BadRequestException(
        'Bạn đã sử dụng mã giảm giá này đủ số lần cho phép.',
      );
    }

    const pricing = this.calculatePricing(coupon, params.productPrice);
    if (pricing.error) throw new BadRequestException(pricing.error);

    return {
      coupon,
      discountAmount: pricing.discountAmount,
      finalPrice: pricing.finalPrice,
    };
  }

  async reserveValidatedCoupon(
    tx: Prisma.TransactionClient,
    params: {
      couponId: string;
      userId: string;
      orderId: string;
      orderItemId: string;
      discountAmount: number;
      expiresAt: Date;
      perUserLimit: number;
    },
  ) {
    await this.expireReservationsInTransaction(tx, {
      couponId: params.couponId,
    });

    const globalReserved = await tx.$executeRaw`
      UPDATE coupons
      SET reserved_count = reserved_count + 1, updated_at = NOW(3)
      WHERE id = ${params.couponId}
        AND deleted_at IS NULL
        AND is_active = true
        AND (starts_at IS NULL OR starts_at <= NOW(3))
        AND (ends_at IS NULL OR ends_at >= NOW(3))
        AND (usage_limit IS NULL OR used_count + reserved_count < usage_limit)
    `;
    if (globalReserved !== 1) {
      throw new ConflictException('Mã giảm giá đã hết lượt sử dụng.');
    }

    await tx.$executeRaw`
      INSERT IGNORE INTO coupon_user_usages
        (coupon_id, user_id, reserved_count, used_count, created_at, updated_at)
      VALUES (${params.couponId}, ${params.userId}, 0, 0, NOW(3), NOW(3))
    `;
    const userReserved = await tx.$executeRaw`
      UPDATE coupon_user_usages
      SET reserved_count = reserved_count + 1, updated_at = NOW(3)
      WHERE coupon_id = ${params.couponId}
        AND user_id = ${params.userId}
        AND used_count + reserved_count < ${params.perUserLimit}
    `;
    if (userReserved !== 1) {
      throw new ConflictException(
        'Bạn đã sử dụng mã giảm giá này đủ số lần cho phép.',
      );
    }

    return tx.couponRedemption.create({
      data: {
        couponId: params.couponId,
        userId: params.userId,
        orderId: params.orderId,
        orderItemId: params.orderItemId,
        status: CouponRedemptionStatus.reserved,
        discountAmount: params.discountAmount,
        expiresAt: params.expiresAt,
      },
    });
  }

  async assertOrderReservations(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    const now = new Date();
    const items = await tx.orderItem.findMany({
      where: { orderId, couponId: { not: null } },
      select: { id: true },
    });
    if (!items.length) return;
    const valid = await tx.couponRedemption.count({
      where: {
        orderId,
        orderItemId: { in: items.map((item) => item.id) },
        OR: [
          { status: CouponRedemptionStatus.consumed },
          {
            status: CouponRedemptionStatus.reserved,
            expiresAt: { gt: now },
          },
        ],
      },
    });
    if (valid !== items.length) {
      throw new BadRequestException(
        'Mã giảm giá của đơn hàng đã hết thời gian giữ chỗ. Vui lòng tạo đơn hàng mới.',
      );
    }
  }

  async consumeOrderRedemptions(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    const couponItems = await tx.orderItem.findMany({
      where: { orderId, couponId: { not: null } },
      select: { id: true },
    });
    if (!couponItems.length) return;
    const redemptions = await tx.couponRedemption.findMany({
      where: {
        orderId,
        orderItemId: { in: couponItems.map((item) => item.id) },
      },
    });
    if (redemptions.length !== couponItems.length) {
      throw new BadRequestException(
        'Mã giảm giá của đơn hàng không còn giữ chỗ hợp lệ.',
      );
    }
    const consumedAt = new Date();

    for (const redemption of redemptions) {
      if (redemption.status === CouponRedemptionStatus.consumed) {
        this.logLifecycle('debug', 'coupon.redemption.consume_duplicate', {
          orderId,
          couponId: redemption.couponId,
          redemptionId: redemption.id,
          status: redemption.status,
        });
        continue;
      }
      if (redemption.status !== CouponRedemptionStatus.reserved) {
        this.logLifecycle('warn', 'coupon.redemption.consume_terminal_rejected', {
          orderId,
          couponId: redemption.couponId,
          redemptionId: redemption.id,
          status: redemption.status,
        });
        throw new BadRequestException(
          'Mã giảm giá của đơn hàng không còn giữ chỗ hợp lệ.',
        );
      }
      if (redemption.expiresAt <= consumedAt) {
        this.logLifecycle('warn', 'coupon.redemption.consume_expired_rejected', {
          orderId,
          couponId: redemption.couponId,
          redemptionId: redemption.id,
          status: redemption.status,
          expiresAt: redemption.expiresAt,
          observedAt: consumedAt,
        });
        throw new BadRequestException(
          'Mã giảm giá của đơn hàng đã hết thời gian giữ chỗ. Vui lòng tạo đơn hàng mới.',
        );
      }

      const consumed = await this.consumeOne(tx, redemption, consumedAt);
      if (!consumed) {
        const current = await tx.couponRedemption.findUnique({
          where: { id: redemption.id },
          select: { status: true },
        });
        if (current?.status === CouponRedemptionStatus.consumed) continue;
        throw new ConflictException(
          'Mã giảm giá vừa hết thời gian giữ chỗ. Vui lòng tạo đơn hàng mới.',
        );
      }
    }
  }

  async reconcilePaidOrderRedemptions(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    const couponItems = await tx.orderItem.findMany({
      where: { orderId, couponId: { not: null } },
      select: { id: true, couponId: true },
    });
    if (!couponItems.length) return [];

    const redemptions = await tx.couponRedemption.findMany({
      where: { orderId },
    });
    const byOrderItemId = new Map(
      redemptions.map((redemption) => [redemption.orderItemId, redemption]),
    );
    const observedAt = new Date();
    const issues: CouponPaidReconciliationIssue[] = [];

    for (const item of couponItems) {
      const redemption = byOrderItemId.get(item.id);
      if (!redemption) {
        issues.push({
          orderId,
          couponId: item.couponId!,
          redemptionId: null,
          previousStatus: 'missing',
          resultingStatus: 'missing',
          expiresAt: null,
          observedAt,
        });
        continue;
      }

      if (redemption.status === CouponRedemptionStatus.consumed) continue;

      if (
        redemption.status === CouponRedemptionStatus.reserved &&
        redemption.expiresAt > observedAt
      ) {
        const consumed = await this.consumeOne(tx, redemption, observedAt);
        if (consumed) continue;

        const current = await tx.couponRedemption.findUnique({
          where: { id: redemption.id },
        });
        if (current?.status === CouponRedemptionStatus.consumed) continue;
        issues.push({
          orderId,
          couponId: redemption.couponId,
          redemptionId: redemption.id,
          previousStatus: redemption.status,
          resultingStatus: current?.status ?? redemption.status,
          expiresAt: redemption.expiresAt,
          observedAt,
        });
        continue;
      }

      if (redemption.status === CouponRedemptionStatus.reserved) {
        const expired = await this.releaseOne(
          tx,
          redemption,
          CouponRedemptionStatus.expired,
        );
        if (!expired) {
          const current = await tx.couponRedemption.findUnique({
            where: { id: redemption.id },
          });
          if (current?.status === CouponRedemptionStatus.consumed) continue;
          issues.push({
            orderId,
            couponId: redemption.couponId,
            redemptionId: redemption.id,
            previousStatus: redemption.status,
            resultingStatus: current?.status ?? redemption.status,
            expiresAt: redemption.expiresAt,
            observedAt,
          });
          continue;
        }
        issues.push({
          orderId,
          couponId: redemption.couponId,
          redemptionId: redemption.id,
          previousStatus: CouponRedemptionStatus.reserved,
          resultingStatus: CouponRedemptionStatus.expired,
          expiresAt: redemption.expiresAt,
          observedAt,
        });
        continue;
      }

      issues.push({
        orderId,
        couponId: redemption.couponId,
        redemptionId: redemption.id,
        previousStatus: redemption.status,
        resultingStatus: redemption.status,
        expiresAt: redemption.expiresAt,
        observedAt,
      });
    }

    return issues;
  }

  async releaseOrderRedemptions(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    if (!order || order.status === OrderStatus.paid) return 0;

    const redemptions = await tx.couponRedemption.findMany({
      where: { orderId, status: CouponRedemptionStatus.reserved },
    });
    const observedAt = new Date();
    let transitionedCount = 0;
    for (const redemption of redemptions) {
      const terminalStatus =
        redemption.expiresAt <= observedAt
          ? CouponRedemptionStatus.expired
          : CouponRedemptionStatus.released;
      if (
        await this.releaseOne(
          tx,
          redemption,
          terminalStatus,
        )
      ) {
        transitionedCount += 1;
      }
    }
    return transitionedCount;
  }

  async expireReservations() {
    const batchSize = 100;
    let expiredCount = 0;

    try {
      while (true) {
        const result = await this.prisma.$transaction((tx) =>
          this.expireReservationBatch(tx, { batchSize }),
        );
        expiredCount += result.expiredCount;
        if (result.selectedCount < batchSize) break;
      }
      return expiredCount;
    } catch (error) {
      this.logLifecycle('error', 'coupon.redemption.expiration_cleanup_failed', {
        error: error instanceof Error ? error.message : 'unknown error',
      });
      throw error;
    }
  }

  availabilityError(coupon: {
    isActive: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
    usageLimit: number | null;
    usedCount: number;
    reservedCount: number;
  }) {
    const now = new Date();
    if (!coupon.isActive) return 'Mã giảm giá hiện đang tạm dừng.';
    if (coupon.startsAt && coupon.startsAt > now) {
      return 'Mã giảm giá chưa bắt đầu.';
    }
    if (coupon.endsAt && coupon.endsAt < now) {
      return 'Mã giảm giá đã hết hạn.';
    }
    if (
      coupon.usageLimit !== null &&
      coupon.usedCount + coupon.reservedCount >= coupon.usageLimit
    ) {
      return 'Mã giảm giá đã hết lượt sử dụng.';
    }
    return null;
  }

  serializeCoupon(coupon: any) {
    const now = new Date();
    const committedUses = coupon.usedCount + coupon.reservedCount;
    const status = !coupon.isActive
      ? 'PAUSED'
      : coupon.startsAt && coupon.startsAt > now
        ? 'SCHEDULED'
        : coupon.endsAt && coupon.endsAt < now
          ? 'EXPIRED'
          : coupon.usageLimit !== null && committedUses >= coupon.usageLimit
            ? 'SOLD_OUT'
            : 'ACTIVE';
    return {
      id: coupon.id,
      productId: coupon.productId,
      code: coupon.code,
      type: coupon.type,
      value: Number(coupon.value),
      minOrderAmount:
        coupon.minOrderAmount === null ? null : Number(coupon.minOrderAmount),
      maxDiscount:
        coupon.maxDiscount === null ? null : Number(coupon.maxDiscount),
      usageLimit: coupon.usageLimit,
      perUserLimit: coupon.perUserLimit,
      reservedCount: coupon.reservedCount,
      usedCount: coupon.usedCount,
      remainingUses:
        coupon.usageLimit === null
          ? null
          : Math.max(0, coupon.usageLimit - committedUses),
      startsAt: coupon.startsAt,
      endsAt: coupon.endsAt,
      isActive: coupon.isActive,
      isPublic: coupon.isPublic,
      status,
      createdAt: coupon.createdAt,
      updatedAt: coupon.updatedAt,
    };
  }

  private async expireCouponReservations(
    client: DbClient,
    couponId: string,
  ) {
    if (client instanceof PrismaService) {
      const batchSize = 100;
      while (true) {
        const result = await client.$transaction((tx) =>
          this.expireReservationBatch(tx, { couponId, batchSize }),
        );
        if (result.selectedCount < batchSize) return;
      }
    }

    await this.expireReservationsInTransaction(client, { couponId });
  }

  private async expireReservationsInTransaction(
    tx: Prisma.TransactionClient,
    options: ExpireReservationOptions,
  ) {
    const batchSize = options.batchSize ?? 100;
    let expiredCount = 0;
    while (true) {
      const result = await this.expireReservationBatch(tx, {
        ...options,
        batchSize,
      });
      expiredCount += result.expiredCount;
      if (result.selectedCount < batchSize) return expiredCount;
    }
  }

  private async expireReservationBatch(
    tx: Prisma.TransactionClient,
    options: ExpireReservationOptions,
  ) {
    const batchSize = Math.max(1, Math.min(options.batchSize ?? 100, 500));
    const expired = await tx.couponRedemption.findMany({
      where: {
        status: CouponRedemptionStatus.reserved,
        expiresAt: { lte: new Date() },
        order: {
          status: { in: [OrderStatus.pending, OrderStatus.cancelled] },
        },
        ...(options.couponId ? { couponId: options.couponId } : {}),
        ...(options.orderId ? { orderId: options.orderId } : {}),
      },
      select: {
        id: true,
        couponId: true,
        userId: true,
        orderId: true,
        expiresAt: true,
      },
      orderBy: { expiresAt: 'asc' },
      take: batchSize,
    });
    const touchedOrderIds = new Set<string>();
    let expiredCount = 0;

    for (const redemption of expired) {
      if (
        await this.releaseOne(
          tx,
          redemption,
          CouponRedemptionStatus.expired,
        )
      ) {
        expiredCount += 1;
        touchedOrderIds.add(redemption.orderId);
      }
    }

    for (const orderId of touchedOrderIds) {
      const remaining = await tx.couponRedemption.count({
        where: { orderId, status: CouponRedemptionStatus.reserved },
      });
      if (remaining === 0) {
        await tx.order.updateMany({
          where: { id: orderId, status: OrderStatus.pending },
          data: { status: OrderStatus.cancelled },
        });
      }
    }

    return { selectedCount: expired.length, expiredCount };
  }

  private async consumeOne(
    tx: Prisma.TransactionClient,
    redemption: { id: string; couponId: string; userId: string },
    consumedAt: Date,
  ) {
    const consumed = await tx.couponRedemption.updateMany({
      where: {
        id: redemption.id,
        status: CouponRedemptionStatus.reserved,
        expiresAt: { gt: consumedAt },
      },
      data: {
        status: CouponRedemptionStatus.consumed,
        consumedAt,
      },
    });
    if (consumed.count !== 1) return false;

    await tx.$executeRaw`
      UPDATE coupons
      SET reserved_count = GREATEST(reserved_count - 1, 0),
          used_count = used_count + 1,
          updated_at = NOW(3)
      WHERE id = ${redemption.couponId}
    `;
    await tx.$executeRaw`
      UPDATE coupon_user_usages
      SET reserved_count = GREATEST(reserved_count - 1, 0),
          used_count = used_count + 1,
          updated_at = NOW(3)
      WHERE coupon_id = ${redemption.couponId}
        AND user_id = ${redemption.userId}
    `;
    return true;
  }

  private logLifecycle(
    level: 'debug' | 'warn' | 'error',
    event: string,
    metadata: Record<string, unknown>,
  ) {
    this.logger[level](JSON.stringify({ event, ...metadata }));
  }

  private async releaseOne(
    tx: Prisma.TransactionClient,
    redemption: { id: string; couponId: string; userId: string },
    status: CouponRedemptionStatus,
  ) {
    const released = await tx.couponRedemption.updateMany({
      where: {
        id: redemption.id,
        status: CouponRedemptionStatus.reserved,
      },
      data: { status, releasedAt: new Date() },
    });
    if (released.count !== 1) return false;
    await tx.$executeRaw`
      UPDATE coupons
      SET reserved_count = GREATEST(reserved_count - 1, 0), updated_at = NOW(3)
      WHERE id = ${redemption.couponId}
    `;
    await tx.$executeRaw`
      UPDATE coupon_user_usages
      SET reserved_count = GREATEST(reserved_count - 1, 0), updated_at = NOW(3)
      WHERE coupon_id = ${redemption.couponId}
        AND user_id = ${redemption.userId}
    `;
    return true;
  }

  private async requireOwnedProduct(userId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        deletedAt: null,
        seller: { userId, deletedAt: null },
      },
      select: { id: true, price: true, status: true },
    });
    if (!product) {
      throw new ForbiddenException(
        'Không tìm thấy sản phẩm hoặc bạn không sở hữu sản phẩm này.',
      );
    }
    return product;
  }

  private rethrowCouponConflict(error: unknown): never {
    if (
      error instanceof PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'Mã giảm giá này đã tồn tại cho sản phẩm.',
      );
    }
    throw error;
  }
}
