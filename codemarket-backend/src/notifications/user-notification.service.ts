import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, UserNotificationPriority, UserNotificationType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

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
  constructor(private readonly prisma: PrismaService) {}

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
        : clientOrOptions.prisma ?? this.prisma;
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
      return { notification: this.toPublic(notification), created: true };
    }

    try {
      const notification = await client.userNotification.create({ data });
      return { notification: this.toPublic(notification), created: true };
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
    return this.prisma.userNotification.count({ where: { userId, readAt: null } });
  }

  async markAsRead(userId: string, id: string): Promise<UserNotificationPublic> {
    const existing = await this.prisma.userNotification.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException("Notification not found");
    if (!existing.readAt) {
      await this.prisma.userNotification.updateMany({
        where: { id, userId, readAt: null },
        data: { readAt: new Date() },
      });
    }
    const updated = await this.prisma.userNotification.findFirstOrThrow({ where: { id, userId } });
    return this.toPublic(updated);
  }

  markAllAsRead(userId: string) {
    return this.prisma.userNotification
      .updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } })
      .then(({ count }) => ({ updatedCount: count }));
  }

  private validateInput(input: UserNotificationInput) {
    if (!input.userId?.trim()) throw new BadRequestException("userId is required");
    if (!input.title?.trim() || input.title.trim().length > 255) {
      throw new BadRequestException("title must be between 1 and 255 characters");
    }
    if (!input.message?.trim()) throw new BadRequestException("message is required");
    if (input.href != null && !this.isSafeHref(input.href)) {
      throw new BadRequestException("href must be an internal relative path");
    }
    if (input.dedupeKey != null && (input.dedupeKey.length === 0 || input.dedupeKey.length > 191)) {
      throw new BadRequestException("dedupeKey must be between 1 and 191 characters");
    }
    if (input.entityType != null && input.entityType.length > 100) {
      throw new BadRequestException("entityType is too long");
    }
    if (input.entityId != null && input.entityId.length > 191) {
      throw new BadRequestException("entityId is too long");
    }
    if (input.metadata !== undefined) {
      let serialized: string;
      try {
        serialized = JSON.stringify(input.metadata);
      } catch {
        throw new BadRequestException("metadata must be JSON serializable");
      }
      if (serialized.length > MAX_METADATA_BYTES) {
        throw new BadRequestException("metadata is too large");
      }
    }
  }

  private isSafeHref(href: string) {
    return href.startsWith("/") && !href.startsWith("//") && !/[\u0000-\u001f]/.test(href);
  }

  private isUniqueConstraintError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
  }

  private toPublic(notification: {
    id: string;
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
