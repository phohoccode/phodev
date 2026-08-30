import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  Prisma,
  SellerStatus,
  UserNotificationPriority,
  UserNotificationType,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  UserNotificationRealtimeService,
  type RealtimeNotification,
} from "./user-notification-realtime.service";
import { UserEmailDeliveryService } from "./user-email-delivery.service";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_METADATA_BYTES = 16_000;

export type UserNotificationInput = {
  userId: string;
  type: UserNotificationType;
  title: string;
  message: string;
  href?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  priority?: UserNotificationPriority;
  dedupeKey?: string | null;
  metadata?: Prisma.InputJsonValue;
};

export type UserNotificationPublic = {
  id: string;
  userId: string;
  type: UserNotificationType;
  title: string;
  message: string;
  href: string | null;
  entityType: string | null;
  entityId: string | null;
  priority: UserNotificationPriority;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type UserNotificationList = {
  items: UserNotificationPublic[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};

export type UserNotificationTransactionClient = Prisma.TransactionClient;
export type UserNotificationOptions = {
  prisma?: UserNotificationTransactionClient;
};

@Injectable()
export class UserNotificationService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtime?: UserNotificationRealtimeService,
    @Optional() private readonly emailDelivery?: UserEmailDeliveryService,
  ) {}

  emitRealtime(notifications: RealtimeNotification[] = []) {
    this.realtime?.emitCreatedMany(notifications);
  }

  async notify(
    input: UserNotificationInput,
    clientOrOptions:
      | UserNotificationTransactionClient
      | PrismaService
      | UserNotificationOptions = this.prisma,
  ): Promise<{ notification: UserNotificationPublic; created: boolean }> {
    this.validateInput(input);
    const client =
      "userNotification" in clientOrOptions
        ? clientOrOptions
        : (clientOrOptions.prisma ?? this.prisma);
    const transactional = "userNotification" in clientOrOptions;
    const data: Prisma.UserNotificationUncheckedCreateInput = {
      userId: input.userId,
      type: input.type,
      title: input.title.trim(),
      message: input.message.trim(),
      href: input.href ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      priority: input.priority ?? UserNotificationPriority.NORMAL,
      dedupeKey: input.dedupeKey ?? null,
      metadata: input.metadata,
    };

    if (!input.dedupeKey) {
      const notification = await client.userNotification.create({ data });
      const publicNotification = this.toPublic(notification);
      if (!transactional) this.realtime?.emitCreated(publicNotification);
      await this.emailDelivery?.enqueueFromNotification(input, client);
      return { notification: publicNotification, created: true };
    }

    try {
      const notification = await client.userNotification.create({ data });
      const publicNotification = this.toPublic(notification);
      if (!transactional) this.realtime?.emitCreated(publicNotification);
      await this.emailDelivery?.enqueueFromNotification(input, client);
      return { notification: publicNotification, created: true };
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) throw error;
      const existing = await client.userNotification.findUnique({
        where: { dedupeKey: input.dedupeKey },
      });
      if (!existing) throw error;
      return { notification: this.toPublic(existing), created: false };
    }
  }

  async listForUser(
    userId: string,
    query: { page?: number; limit?: number; unread?: boolean } = {},
  ): Promise<UserNotificationList> {
    const page = Math.max(1, Math.trunc(query.page ?? 1));
    const limit = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Math.trunc(query.limit ?? DEFAULT_PAGE_SIZE)),
    );
    const where: Prisma.UserNotificationWhereInput = {
      userId,
      ...(query.unread === true ? { readAt: null } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.userNotification.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.userNotification.count({ where }),
    ]);
    return {
      items: items.map((item) => this.toPublic(item)),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasNext: page < Math.max(1, Math.ceil(total / limit)),
      hasPrev: page > 1,
    };
  }

  getUnreadCount(userId: string) {
    return this.prisma.userNotification.count({
      where: { userId, readAt: null },
    });
  }

  async markAsRead(
    userId: string,
    id: string,
  ): Promise<UserNotificationPublic> {
    const existing = await this.prisma.userNotification.findFirst({
      where: { id, userId },
    });
    if (!existing) throw new NotFoundException("Không tìm thấy thông báo.");
    if (!existing.readAt) {
      await this.prisma.userNotification.updateMany({
        where: { id, userId, readAt: null },
        data: { readAt: new Date() },
      });
    }
    const updated = await this.prisma.userNotification.findFirstOrThrow({
      where: { id, userId },
    });
    return this.toPublic(updated);
  }

  markAllAsRead(userId: string) {
    return this.prisma.userNotification
      .updateMany({
        where: { userId, readAt: null },
        data: { readAt: new Date() },
      })
      .then(({ count }) => ({ updatedCount: count }));
  }

  async notifyOrderPaid(
    orderId: string,
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
  ) {
    const order = await client.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        orderNumber: true,
        items: {
          select: {
            id: true,
            productTitle: true,
            seller: { select: { userId: true } },
          },
        },
      },
    });
    if (!order) return [];
    const events: RealtimeNotification[] = [];
    const buyerNotification = await this.notify(
      {
        userId: order.userId,
        type: UserNotificationType.ORDER_PAID,
        title: "Thanh toán thành công",
        message: `Thanh toán cho đơn hàng #${order.orderNumber} đã được xác nhận.`,
        href: "/dashboard/purchases",
        entityType: "ORDER",
        entityId: order.id,
        dedupeKey: `buyer:order-paid:${order.id}:${order.userId}`,
      },
      client,
    );
    if (buyerNotification.created) events.push(buyerNotification.notification);
    for (const item of order.items) {
      const sellerNotification = await this.notify(
        {
          userId: item.seller.userId,
          type: UserNotificationType.NEW_SALE,
          title: "Có đơn hàng mới",
          message: `Sản phẩm “${item.productTitle}” vừa có đơn hàng mới #${order.orderNumber}.`,
          href: "/seller/orders",
          entityType: "ORDER",
          entityId: order.id,
          dedupeKey: `seller:new-sale:${item.id}:${item.seller.userId}`,
        },
        client,
      );
      if (sellerNotification.created)
        events.push(sellerNotification.notification);
    }
    return events;
  }

  async notifyOrderCancelled(
    orderId: string,
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
  ) {
    const order = await client.order.findUnique({
      where: { id: orderId },
      select: { id: true, userId: true, orderNumber: true },
    });
    if (!order) return [];
    const result = await this.notify(
      {
        userId: order.userId,
        type: UserNotificationType.ORDER_CANCELLED,
        title: "Đơn hàng đã hủy",
        message: `Đơn hàng #${order.orderNumber} đã được hủy.`,
        href: "/dashboard/purchases",
        entityType: "ORDER",
        entityId: order.id,
        dedupeKey: `buyer:order-cancelled:${order.id}:${order.userId}`,
      },
      client,
    );
    return result.created ? [result.notification] : [];
  }

  async notifyRefundTransition(
    refundId: string,
    type: "REFUND_APPROVED" | "REFUND_REJECTED" | "REFUND_COMPLETED",
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
  ) {
    const refund = await client.refund.findUnique({
      where: { id: refundId },
      select: {
        id: true,
        buyerId: true,
        orderId: true,
        reason: true,
        order: { select: { orderNumber: true } },
      },
    });
    if (!refund) return [];
    const content = {
      [UserNotificationType.REFUND_APPROVED]: [
        "Hoàn tiền đã được duyệt",
        `Yêu cầu hoàn tiền cho đơn hàng #${refund.order.orderNumber} đã được Admin duyệt.`,
      ],
      [UserNotificationType.REFUND_REJECTED]: [
        "Yêu cầu hoàn tiền bị từ chối",
        `Yêu cầu hoàn tiền cho đơn hàng #${refund.order.orderNumber} đã bị từ chối.`,
      ],
      [UserNotificationType.REFUND_COMPLETED]: [
        "Hoàn tiền đã hoàn tất",
        `Khoản hoàn tiền cho đơn hàng #${refund.order.orderNumber} đã được hoàn tất.`,
      ],
    }[type];
    const result = await this.notify(
      {
        userId: refund.buyerId,
        type,
        title: content[0],
        message: content[1],
        href: `/dashboard/refunds/${refund.id}`,
        entityType: "REFUND",
        entityId: refund.id,
        dedupeKey: `buyer:${type.toLowerCase().replaceAll("_", "-")}:${refund.id}:${refund.buyerId}`,
      },
      client,
    );
    return result.created ? [result.notification] : [];
  }

  async notifyDisputeOpened(
    disputeId: string,
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
  ) {
    const dispute = await client.dispute.findUnique({
      where: { id: disputeId },
      select: {
        id: true,
        seller: { select: { userId: true } },
        order: { select: { orderNumber: true } },
      },
    });
    if (!dispute) return [];
    const result = await this.notify(
      {
        userId: dispute.seller.userId,
        type: UserNotificationType.DISPUTE_OPENED,
        title: "Có tranh chấp mới",
        message: `Đơn hàng #${dispute.order.orderNumber} vừa có tranh chấp cần xử lý.`,
        href: `/seller/disputes/${dispute.id}`,
        entityType: "DISPUTE",
        entityId: dispute.id,
        dedupeKey: `seller:dispute-opened:${dispute.id}:${dispute.seller.userId}`,
      },
      client,
    );
    return result.created ? [result.notification] : [];
  }

  async notifyDisputeResolved(
    disputeId: string,
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
  ) {
    const dispute = await client.dispute.findUnique({
      where: { id: disputeId },
      select: {
        id: true,
        buyerId: true,
        seller: { select: { userId: true } },
        order: { select: { orderNumber: true } },
      },
    });
    if (!dispute) return [];
    const recipients = [
      {
        userId: dispute.buyerId,
        href: `/dashboard/disputes/${dispute.id}`,
        prefix: "buyer",
      },
      {
        userId: dispute.seller.userId,
        href: `/seller/disputes/${dispute.id}`,
        prefix: "seller",
      },
    ];
    const events: RealtimeNotification[] = [];
    for (const recipient of recipients) {
      const result = await this.notify(
        {
          userId: recipient.userId,
          type: UserNotificationType.DISPUTE_RESOLVED,
          title: "Tranh chấp đã được giải quyết",
          message: `Tranh chấp của đơn hàng #${dispute.order.orderNumber} đã được giải quyết.`,
          href: recipient.href,
          entityType: "DISPUTE",
          entityId: dispute.id,
          dedupeKey: `${recipient.prefix}:dispute-resolved:${dispute.id}:${recipient.userId}`,
        },
        client,
      );
      if (result.created) events.push(result.notification);
    }
    return events;
  }

  async notifySellerStatus(
    sellerId: string,
    type: "SELLER_APPROVED" | "SELLER_REJECTED" | "SELLER_SUSPENDED",
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
    previousStatus?: SellerStatus,
  ) {
    const seller = await client.sellerProfile.findUnique({
      where: { id: sellerId },
      select: { id: true, userId: true, updatedAt: true },
    });
    if (!seller) return [];
    const restoredContent = [
      "Tài khoản người bán đã được khôi phục",
      "Quyền người bán của bạn đã được Admin khôi phục.",
    ];
    const content = {
      [UserNotificationType.SELLER_APPROVED]: [
        "Hồ sơ người bán đã được duyệt",
        "Hồ sơ người bán của bạn đã được Admin chấp thuận.",
      ],
      [UserNotificationType.SELLER_REJECTED]: [
        "Hồ sơ người bán bị từ chối",
        "Hồ sơ người bán của bạn chưa được chấp thuận.",
      ],
      [UserNotificationType.SELLER_SUSPENDED]: [
        "Tài khoản người bán bị tạm ngưng",
        "Quyền người bán của bạn đang bị tạm ngưng. Vui lòng liên hệ Admin để biết thêm thông tin.",
      ],
    }[type];
    const displayContent =
      previousStatus === SellerStatus.suspended &&
      type === UserNotificationType.SELLER_APPROVED
        ? restoredContent
        : content;
    const result = await this.notify(
      {
        userId: seller.userId,
        type,
        title: displayContent[0],
        message: displayContent[1],
        href: "/seller/profile",
        entityType: "SELLER",
        entityId: seller.id,
        dedupeKey: `seller:${type.toLowerCase().replaceAll("_", "-")}:${seller.id}:${seller.userId}:${seller.updatedAt.toISOString()}`,
      },
      client,
    );
    return result.created ? [result.notification] : [];
  }

  async notifyProductTransition(
    productId: string,
    type: "PRODUCT_APPROVED" | "PRODUCT_REJECTED" | "PRODUCT_ADMIN_HIDDEN",
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
  ) {
    const product = await client.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        title: true,
        updatedAt: true,
        seller: { select: { userId: true } },
      },
    });
    if (!product) return [];
    const content = {
      [UserNotificationType.PRODUCT_APPROVED]: [
        "Sản phẩm đã được duyệt",
        `Sản phẩm “${product.title}” đã được Admin duyệt.`,
      ],
      [UserNotificationType.PRODUCT_REJECTED]: [
        "Sản phẩm bị từ chối",
        `Sản phẩm “${product.title}” chưa được Admin chấp thuận.`,
      ],
      [UserNotificationType.PRODUCT_ADMIN_HIDDEN]: [
        "Sản phẩm đã bị ẩn",
        `Admin đã ẩn sản phẩm “${product.title}”.`,
      ],
    }[type];
    const result = await this.notify(
      {
        userId: product.seller.userId,
        type,
        title: content[0],
        message: content[1],
        href: "/seller/products",
        entityType: "PRODUCT",
        entityId: product.id,
        dedupeKey: `seller:${type.toLowerCase().replaceAll("_", "-")}:${product.id}:${product.seller.userId}:${product.updatedAt.toISOString()}`,
      },
      client,
    );
    return result.created ? [result.notification] : [];
  }

  async notifyPayoutTransition(
    payoutId: string,
    type: "PAYOUT_APPROVED" | "PAYOUT_REJECTED" | "PAYOUT_PAID",
    client: UserNotificationTransactionClient | PrismaService = this.prisma,
  ) {
    const payout = await client.payoutRequest.findUnique({
      where: { id: payoutId },
      select: { id: true, seller: { select: { userId: true } }, amount: true },
    });
    if (!payout) return [];
    const content = {
      [UserNotificationType.PAYOUT_APPROVED]: [
        "Yêu cầu rút tiền đã được duyệt",
        "Yêu cầu rút tiền của bạn đã được Admin duyệt.",
      ],
      [UserNotificationType.PAYOUT_REJECTED]: [
        "Yêu cầu rút tiền bị từ chối",
        "Yêu cầu rút tiền của bạn đã bị từ chối.",
      ],
      [UserNotificationType.PAYOUT_PAID]: [
        "Yêu cầu rút tiền đã được thanh toán",
        "Yêu cầu rút tiền của bạn đã được thanh toán.",
      ],
    }[type];
    const result = await this.notify(
      {
        userId: payout.seller.userId,
        type,
        title: content[0],
        message: content[1],
        href: "/seller/payouts",
        entityType: "PAYOUT",
        entityId: payout.id,
        dedupeKey: `seller:${type.toLowerCase().replaceAll("_", "-")}:${payout.id}:${payout.seller.userId}`,
      },
      client,
    );
    return result.created ? [result.notification] : [];
  }

  private validateInput(input: UserNotificationInput) {
    if (!input.userId?.trim())
      throw new BadRequestException("Thiếu thông tin người nhận.");
    if (!input.title?.trim() || input.title.trim().length > 255) {
      throw new BadRequestException(
        "Tiêu đề phải có từ 1 đến 255 ký tự.",
      );
    }
    if (!input.message?.trim())
      throw new BadRequestException("Nội dung thông báo không được để trống.");
    if (input.href != null && !this.isSafeHref(input.href)) {
      throw new BadRequestException("Liên kết thông báo không hợp lệ.");
    }
    if (
      input.dedupeKey != null &&
      (input.dedupeKey.length === 0 || input.dedupeKey.length > 191)
    ) {
      throw new BadRequestException(
        "Mã nhận diện thông báo không hợp lệ.",
      );
    }
    if (input.entityType != null && input.entityType.length > 100) {
      throw new BadRequestException("Loại đối tượng không hợp lệ.");
    }
    if (input.entityId != null && input.entityId.length > 191) {
      throw new BadRequestException("Mã đối tượng không hợp lệ.");
    }
    if (input.metadata !== undefined) {
      let serialized: string;
      try {
        serialized = JSON.stringify(input.metadata);
      } catch {
        throw new BadRequestException("Thông tin bổ sung không hợp lệ.");
      }
      if (serialized.length > MAX_METADATA_BYTES) {
        throw new BadRequestException("Thông tin bổ sung quá dài.");
      }
    }
  }

  private isSafeHref(href: string) {
    return (
      href.startsWith("/") &&
      !href.startsWith("//") &&
      !/[\u0000-\u001f]/.test(href)
    );
  }

  private isUniqueConstraintError(
    error: unknown,
  ): error is Prisma.PrismaClientKnownRequestError {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    );
  }

  private toPublic(notification: {
    id: string;
    userId: string;
    type: UserNotificationType;
    title: string;
    message: string;
    href: string | null;
    entityType: string | null;
    entityId: string | null;
    priority: UserNotificationPriority;
    readAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): UserNotificationPublic {
    return {
      id: notification.id,
      userId: notification.userId,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      href: notification.href,
      entityType: notification.entityType,
      entityId: notification.entityId,
      priority: notification.priority,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
      updatedAt: notification.updatedAt,
    };
  }
}
