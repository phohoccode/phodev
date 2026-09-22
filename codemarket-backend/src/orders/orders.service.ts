import { createHash } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ProductStatus,
  RoleName,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CouponsService } from "../coupons/coupons.service";
import { CreateOrderDto } from "./dto/create-order.dto";
import { OrderQueryDto } from "./dto/order-query.dto";
import { SellerApprovalService } from "../seller/seller-approval.service";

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
          currentProductFile: {
            select: { id: true, version: true, publishedAt: true },
          },
          files: {
            where: { isActive: true, deletedAt: null },
            orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
            take: 20,
            select: {
              id: true,
              originalName: true,
              fileExt: true,
              size: true,
              version: true,
            },
          },
        },
      },
      productFile: {
        select: {
          id: true,
          version: true,
          publishedAt: true,
        },
      },
      seller: {
        select: { id: true, shopName: true, slug: true, userId: true },
      },
      refunds: {
        orderBy: { requestedAt: "desc" as const },
        take: 1,
        select: {
          id: true,
          status: true,
          source: true,
          walletStatus: true,
          reason: true,
          amount: true,
          requestedAt: true,
          completedAt: true,
          failureReason: true,
        },
      },
    },
  },
  payments: {
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    // Detail needs recent attempts for paymentAction. Older attempts are
    // available through the dedicated paginated payment-history endpoint.
    take: 20,
  },
  couponRedemptions: {
    select: {
      orderItemId: true,
      status: true,
      expiresAt: true,
    },
  },
};

const orderListPaymentInclude = {
  orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
  take: 20,
  select: {
    method: true,
    status: true,
    checkoutUrl: true,
    expiredAt: true,
    providerData: true,
  },
};

const orderListCouponRedemptionInclude = {
  select: {
    orderItemId: true,
    status: true,
    expiresAt: true,
  },
};

type PaymentAction = "RESUME" | "RETRY" | "NONE";

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
    private readonly sellerApprovalService: SellerApprovalService,
  ) {}

  async createFromCart(
    userId: string,
    dto: CreateOrderDto,
    transactionAttempt = 0,
  ) {
    const checkoutKey = dto.idempotencyKey;
    const existingOrder = await this.findByCheckoutKey(userId, checkoutKey);
    if (existingOrder) {
      return this.resolveIdempotentOrder(
        userId,
        checkoutKey,
        existingOrder,
        "existing_order_reused",
      );
    }

    await this.couponsService.expireReservations();
    const buyerSeller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    let result: {
      orderId: string;
      reused: boolean;
      realtimeNotifications?: Awaited<
        ReturnType<CouponsService["reconcileCheckoutReservationCapacity"]>
      >;
    };

    try {
      result = await this.prisma.$transaction(
        async (tx) => {
          const concurrentOrder = await tx.order.findUnique({
            where: { userId_checkoutKey: { userId, checkoutKey } },
            select: { id: true, deletedAt: true },
          });
          if (concurrentOrder) {
            if (concurrentOrder.deletedAt) {
              this.logCheckoutEvent(
                "conflict",
                userId,
                checkoutKey,
                concurrentOrder.id,
              );
              throw new ConflictException(
                "Lần thanh toán này không còn khả dụng.",
              );
            }
            return {
              orderId: concurrentOrder.id,
              reused: true,
              realtimeNotifications: [],
            };
          }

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
                      currentProductFileId: true,
                    },
                  },
                },
                orderBy: { createdAt: "asc" },
              },
            },
          });

          if (!cart || cart.items.length === 0) {
            throw new BadRequestException("Giỏ hàng đang trống.");
          }
          const invalidItem = cart.items.find(
            (item) =>
              item.product.deletedAt ||
              item.product.status !== ProductStatus.approved,
          );
          if (invalidItem) {
            throw new BadRequestException(
              "Giỏ hàng có sản phẩm không còn khả dụng.",
            );
          }

          const productIds = cart.items.map((item) => item.productId).sort();
          await tx.$queryRaw(
            Prisma.sql`SELECT id FROM products WHERE id IN (${Prisma.join(
              productIds,
            )}) ORDER BY id FOR UPDATE`,
          );
          const versionRows = await tx.product.findMany({
            where: { id: { in: productIds } },
            select: {
              id: true,
              status: true,
              deletedAt: true,
              currentProductFileId: true,
              currentProductFile: {
                select: {
                  id: true,
                  productId: true,
                  version: true,
                  publishedAt: true,
                  deletedAt: true,
                },
              },
            },
          });
          const versionByProduct = new Map(
            versionRows.map((product) => [product.id, product]),
          );
          const invalidVersion = cart.items.find((item) => {
            const product = versionByProduct.get(item.productId);
            return (
              !product ||
              product.deletedAt ||
              product.status !== ProductStatus.approved ||
              !product.currentProductFileId ||
              !product.currentProductFile ||
              product.currentProductFile.deletedAt ||
              !product.currentProductFile.version ||
              !product.currentProductFile.publishedAt ||
              product.currentProductFile.productId !== product.id
            );
          });
          if (invalidVersion) {
            throw new BadRequestException(
              "Giỏ hàng có sản phẩm chưa có phiên bản nguồn khả dụng.",
            );
          }

          if (
            buyerSeller &&
            cart.items.some((item) => item.product.sellerId === buyerSeller.id)
          ) {
            throw new BadRequestException(
              "Bạn không thể mua sản phẩm của chính mình.",
            );
          }

          const realtimeNotifications =
            await this.couponsService.reconcileCheckoutReservationCapacity(
              tx,
              cart.items
                .map((item) => item.couponId)
                .filter((couponId): couponId is string => Boolean(couponId)),
              userId,
            );

          const prepared: Array<{
            item: (typeof cart.items)[number];
            originalPrice: number;
            discountAmount: number;
            finalPrice: number;
            coupon:
              | Awaited<
                  ReturnType<CouponsService["validateForProduct"]>
                >["coupon"]
              | null;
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
            const validated = await this.couponsService.validateForProduct(
              tx,
              {
                productId: item.productId,
                productPrice: originalPrice,
                userId,
                couponId: item.couponId,
              },
              { skipReservationCleanup: true },
            );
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
            throw new BadRequestException("Tổng thanh toán phải lớn hơn 0đ.");
          }

          const order = await tx.order.create({
            data: {
              userId,
              checkoutKey,
              orderNumber: this.generateOrderNumber(),
              status: OrderStatus.pending,
              subtotal,
              discountTotal,
              total,
              items: {
                create: prepared.map((entry) => ({
                  productId: entry.item.product.id,
                  productFileId: versionByProduct.get(entry.item.product.id)!
                    .currentProductFileId,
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
              throw new BadRequestException("Không thể tạo chi tiết đơn hàng.");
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
          return {
            orderId: order.id,
            reused: false,
            realtimeNotifications,
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5_000,
          timeout: 15_000,
        },
      );
    } catch (error) {
      if (
        transactionAttempt < 2 &&
        this.isRetryableTransactionConflict(error)
      ) {
        this.logger.warn(
          JSON.stringify({
            event: "checkout.transaction.deadlock_retry",
            userId,
            attempt: transactionAttempt + 1,
            checkoutKeyHash: createHash("sha256")
              .update(checkoutKey)
              .digest("hex")
              .slice(0, 12),
          }),
        );
        return this.createFromCart(userId, dto, transactionAttempt + 1);
      }
      if (!this.isUniqueConstraintError(error)) throw error;

      const concurrentOrder = await this.findByCheckoutKey(userId, checkoutKey);
      if (!concurrentOrder) throw error;

      return this.resolveIdempotentOrder(
        userId,
        checkoutKey,
        concurrentOrder,
        "concurrent_create_resolved",
      );
    }

    this.logCheckoutEvent(
      result.reused ? "transaction_order_reused" : "order_created",
      userId,
      checkoutKey,
      result.orderId,
    );
    this.couponsService.emitRealtimeNotifications(
      result.realtimeNotifications ?? [],
    );
    return this.findOne(userId, RoleName.user, result.orderId);
  }

  async findUserOrders(userId: string, query: OrderQueryDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { userId, deletedAt: null };
    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          ...orderInclude,
          payments: orderListPaymentInclude,
          couponRedemptions: orderListCouponRedemptionInclude,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);
    const items = orders.map((order) =>
      this.serializeOrder(order, {
        includePaymentDetails: false,
        audience: "buyer",
      }),
    );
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

  async findMessengerOrders(
    userId: string,
    options: { limit?: number; status?: OrderStatus } = {},
  ) {
    const limit = Math.min(10, Math.max(1, options.limit ?? 5));
    const orders = await this.prisma.order.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(options.status ? { status: options.status } : {}),
      },
      select: {
        orderNumber: true,
        status: true,
        total: true,
        paidAt: true,
        createdAt: true,
        items: {
          select: { productTitle: true },
          orderBy: { createdAt: "asc" },
          take: 5,
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return orders.map((order) => ({
      orderNumber: order.orderNumber,
      status: order.status,
      total: Number(order.total),
      paidAt: order.paidAt,
      createdAt: order.createdAt,
      products: order.items.map((item) => item.productTitle),
    }));
  }

  async findMessengerOwnedOrder(userId: string, identifier: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        userId,
        deletedAt: null,
        OR: [{ id: identifier }, { orderNumber: identifier }],
      },
      select: {
        orderNumber: true,
        status: true,
        total: true,
        paidAt: true,
        createdAt: true,
        updatedAt: true,
        items: {
          select: { productTitle: true },
          orderBy: { createdAt: "asc" },
          take: 5,
        },
      },
    });
    if (!order) return null;
    return {
      orderNumber: order.orderNumber,
      status: order.status,
      total: Number(order.total),
      paidAt: order.paidAt,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      products: order.items.map((item) => item.productTitle),
    };
  }

  /**
   * Preserve the legacy GET /orders array contract used by the existing Web
   * application. Pagination lives at GET /orders/page for newer clients.
   */
  async findUserOrdersLegacy(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId, deletedAt: null },
      include: orderInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    return orders.map((order) => this.serializeOrder(order));
  }

  async findSellerOrders(userId: string) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!seller) {
      throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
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
                currentProductFile: {
                  select: { id: true, version: true, publishedAt: true },
                },
                files: {
                  where: { isActive: true, deletedAt: null },
                  orderBy: [
                    { createdAt: "desc" as const },
                    { id: "desc" as const },
                  ],
                  take: 20,
                  select: {
                    id: true,
                    originalName: true,
                    fileExt: true,
                    size: true,
                    version: true,
                  },
                },
              },
            },
            productFile: {
              select: { id: true, version: true, publishedAt: true },
            },
            seller: {
              select: { id: true, shopName: true, slug: true, userId: true },
            },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    return orders.map((order) =>
      this.serializeOrder(order, {
        audience: "seller",
        includePaymentDetails: false,
      }),
    );
  }

  async findOne(userId: string, role: RoleName, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });

    if (!order || order.deletedAt) {
      throw new NotFoundException("Không tìm thấy đơn hàng.");
    }

    if (role === RoleName.admin) {
      return this.serializeOrder(order);
    }
    if (order.userId === userId) {
      return this.serializeOrder(order, { audience: "buyer" });
    }

    if (role === RoleName.seller) {
      const seller = await this.prisma.sellerProfile.findUnique({
        where: { userId },
        select: { id: true },
      });

      if (seller && order.items.some((item) => item.sellerId === seller.id)) {
        await this.sellerApprovalService.assertApproved(userId, role);
        return this.serializeOrder(
          {
            ...order,
            items: order.items.filter((item) => item.sellerId === seller.id),
          },
          { audience: "seller", includePaymentDetails: false },
        );
      }
    }

    throw new ForbiddenException("Bạn không có quyền xem đơn hàng này.");
  }

  private serializeOrder(
    order: any,
    options: {
      includePaymentDetails?: boolean;
      audience?: "buyer" | "seller" | "admin";
    } = {},
  ) {
    const buyerSafe = options.audience === "buyer";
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
      purchasedVersion: item.productFile
        ? {
            id: item.productFile.id,
            version: item.productFile.version,
            publishedAt: item.productFile.publishedAt,
          }
        : null,
      currentVersion: item.product?.currentProductFile
        ? {
            id: item.product.currentProductFile.id,
            version: item.product.currentProductFile.version,
            publishedAt: item.product.currentProductFile.publishedAt,
          }
        : null,
      ...(buyerSafe
        ? {
            couponCode: item.couponCode,
            couponType: item.couponType,
            couponValue:
              item.couponValue === null || item.couponValue === undefined
                ? null
                : Number(item.couponValue),
          }
        : {
            couponId: item.couponId,
            couponCode: item.couponCode,
            couponType: item.couponType,
            couponValue:
              item.couponValue === null || item.couponValue === undefined
                ? null
                : Number(item.couponValue),
          }),
      product: item.product
        ? buyerSafe
          ? {
              id: item.product.id,
              title: item.product.title,
              slug: item.product.slug,
              price: Number(item.product.price),
            }
          : {
              ...item.product,
              price: Number(item.product.price),
            }
        : null,
      seller: item.seller
        ? buyerSafe
          ? {
              id: item.seller.id,
              shopName: item.seller.shopName,
              slug: item.seller.slug,
            }
          : item.seller
        : null,
      refund: item.refunds?.[0]
        ? {
            ...item.refunds[0],
            amount: Number(item.refunds[0].amount),
          }
        : null,
    }));

    const activePayment = this.activePayosPayment(order.payments ?? []);
    const externallyPaidUnfinalized = (order.payments ?? []).some(
      (payment: any) => this.isExternallyPaidUnfinalized(payment),
    );
    const paymentAction: PaymentAction =
      order.status !== OrderStatus.pending
        ? "NONE"
        : externallyPaidUnfinalized
          ? "NONE"
        : activePayment
          ? "RESUME"
          : this.canRetryPayment(order)
            ? "RETRY"
            : "NONE";

    const buyerPayload = {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      subtotal: Number(order.subtotal),
      discountTotal: Number(order.discountTotal),
      total: Number(order.total),
      paidAt: order.paidAt,
      createdAt: order.createdAt,
      paymentAction,
      paymentExpiresAt:
        paymentAction === "RESUME" ? (activePayment?.expiredAt ?? null) : null,
      items,
      payments:
        options.includePaymentDetails === false
          ? []
          : (order.payments?.map((payment: any) =>
              this.serializeOrderPayment(payment),
            ) ?? []),
    };
    if (buyerSafe) return buyerPayload;
    return {
      ...buyerPayload,
      userId: order.userId,
      updatedAt: order.updatedAt,
      user: order.user,
    };
  }

  private generateOrderNumber() {
    return `CM-${Date.now()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
  }

  private serializeOrderPayment(payment: any) {
    const providerData =
      payment.providerData && typeof payment.providerData === "object"
        ? (payment.providerData as Record<string, unknown>)
        : {};
    const storedProviderStatus =
      typeof providerData.status === "string" ? providerData.status : undefined;
    const paymentExpired = this.isPaymentExpired(payment);
    return {
      id: payment.id,
      orderId: payment.orderId,
      amount: Number(payment.amount),
      method: payment.method,
      status: payment.status,
      transactionId: payment.transactionId,
      providerTransactionId: payment.providerTransactionId,
      orderCode: payment.orderCode,
      checkoutUrl: payment.checkoutUrl,
      qrCode: payment.qrCode,
      expiredAt: payment.expiredAt,
      isExpired: paymentExpired,
      paidAt: payment.paidAt,
      providerStatus: storedProviderStatus,
      requiresManualReview:
        providerData.reconciliationState === "amount_mismatch",
      createdAt: payment.createdAt,
    };
  }

  private activePayosPayment(payments: any[]) {
    return payments.find(
      (payment) =>
        payment.method === PaymentMethod.payos &&
        payment.status === PaymentStatus.pending &&
        Boolean(payment.checkoutUrl) &&
        this.isActivePayment(payment),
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

  private isActivePayment(payment: any) {
    return (
      !this.isExternallyPaidUnfinalized(payment) &&
      !this.isPaymentExpired(payment) && !this.isTerminalProviderStatus(payment)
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

  private isPaymentExpired(payment: any) {
    if (payment.status !== PaymentStatus.pending || !payment.expiredAt) {
      return false;
    }
    const timestamp = new Date(payment.expiredAt).getTime();
    return Number.isFinite(timestamp) && timestamp <= Date.now();
  }

  private isTerminalProviderStatus(payment: any) {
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

  private findByCheckoutKey(userId: string, checkoutKey: string) {
    return this.prisma.order.findUnique({
      where: { userId_checkoutKey: { userId, checkoutKey } },
      select: { id: true, deletedAt: true },
    });
  }

  private async resolveIdempotentOrder(
    userId: string,
    checkoutKey: string,
    order: { id: string; deletedAt: Date | null },
    event: string,
  ) {
    if (order.deletedAt) {
      this.logCheckoutEvent("conflict", userId, checkoutKey, order.id);
      throw new ConflictException("Lần thanh toán này không còn khả dụng.");
    }
    this.logCheckoutEvent(event, userId, checkoutKey, order.id);
    return this.findOne(userId, RoleName.user, order.id);
  }

  private isUniqueConstraintError(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    );
  }

  private isRetryableTransactionConflict(error: unknown) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
    if (error.code === "P2034") return true;
    const meta = error.meta as Record<string, unknown> | undefined;
    return error.code === "P2010" && String(meta?.code) === "1213";
  }

  private logCheckoutEvent(
    event: string,
    userId: string,
    checkoutKey: string,
    orderId: string,
  ) {
    this.logger.log(
      JSON.stringify({
        event: `checkout.idempotency.${event}`,
        userId,
        orderId,
        checkoutKeyHash: createHash("sha256")
          .update(checkoutKey)
          .digest("hex")
          .slice(0, 12),
      }),
    );
  }

  private couponReservationMinutes() {
    const value = Number(process.env.COUPON_RESERVATION_MINUTES ?? 15);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 15;
  }
}
