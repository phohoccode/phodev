import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ShopActivityEventStatus,
  ShopActivityEventType,
  UserEmailDeliveryStatus,
  UserEmailDeliveryType,
  UserNotificationPriority,
  UserNotificationType,
  UserStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ShopActivityEventService } from "./shop-activity-event.service";
import { UserNotificationService } from "./user-notification.service";

const DEFAULT_POLL_INTERVAL_MS = 5_000;
const DEFAULT_EVENT_BATCH_SIZE = 10;
const DEFAULT_FOLLOWER_BATCH_SIZE = 200;
const DEFAULT_LEASE_TIMEOUT_MS = 120_000;
const DEFAULT_BASE_RETRY_DELAY_MS = 30_000;
const DEFAULT_MAX_RETRY_DELAY_MS = 3_600_000;
const MAX_ERROR_LENGTH = 1_000;

class ShopActivityLeaseLostError extends Error {}

@Injectable()
export class ShopActivityFanoutWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ShopActivityFanoutWorker.name);
  private readonly workerId = `${hostname()}:${process.pid}:${randomUUID()}`;
  private timer?: ReturnType<typeof setTimeout>;
  private activeRun?: Promise<number>;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly events: ShopActivityEventService,
    private readonly notifications: UserNotificationService,
  ) {}

  onModuleInit() {
    if (this.isEnabled()) this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await this.activeRun;
  }

  async processOnce() {
    await this.events.captureDueFirstPublicTransitions(this.eventBatchSize());
    const now = new Date();
    const staleBefore = new Date(now.getTime() - this.leaseTimeoutMs());
    const candidates = await this.prisma.shopActivityEvent.findMany({
      where: {
        OR: [
          {
            status: ShopActivityEventStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: ShopActivityEventStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: staleBefore } }],
          },
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: this.eventBatchSize(),
      select: { id: true, status: true },
    });

    let claimed = 0;
    for (const candidate of candidates) {
      if (await this.claimAndProcess(candidate)) claimed += 1;
    }
    return claimed;
  }

  private async claimAndProcess(candidate: {
    id: string;
    status: ShopActivityEventStatus;
  }) {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - this.leaseTimeoutMs());
    const claim = await this.prisma.shopActivityEvent.updateMany({
      where: {
        id: candidate.id,
        OR: [
          {
            status: ShopActivityEventStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: ShopActivityEventStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: staleBefore } }],
          },
        ],
      },
      data: {
        status: ShopActivityEventStatus.PROCESSING,
        attempts: { increment: 1 },
        lockedAt: now,
        lockedBy: this.workerId,
      },
    });
    if (claim.count !== 1) return false;

    const event = await this.prisma.shopActivityEvent.findUnique({
      where: { id: candidate.id },
      include: { seller: { select: { userId: true } } },
    });
    if (!event) return true;

    this.logger.log({
      event: "shop_activity_fanout_claimed",
      eventId: event.id,
      eventType: event.type,
      sellerId: event.sellerId,
      attempt: event.attempts,
      recoveredStaleLease:
        candidate.status === ShopActivityEventStatus.PROCESSING,
    });

    try {
      let cursor = event.lastProcessedFollowId;
      while (!this.stopped) {
        const followers = await this.prisma.shopFollow.findMany({
          where: {
            sellerId: event.sellerId,
            followerId: { not: event.seller.userId },
            createdAt: { lte: event.occurredAt },
            ...(event.type === ShopActivityEventType.SHOP_NEW_PRODUCT
              ? {
                  notifyNewProducts: true,
                  newProductsEnabledAt: { lte: event.occurredAt },
                }
              : {
                  notifyVouchers: true,
                  vouchersEnabledAt: { lte: event.occurredAt },
                }),
            ...(cursor ? { id: { gt: cursor } } : {}),
          },
          orderBy: { id: "asc" },
          take: this.followerBatchSize(),
          select: {
            id: true,
            followerId: true,
            emailEnabled: true,
            follower: {
              select: {
                email: true,
                emailVerified: true,
                status: true,
                deletedAt: true,
              },
            },
          },
        });
        if (!followers.length) {
          await this.finish(event.id);
          break;
        }

        const persisted = await this.persistBatch(event, followers);
        this.notifications.emitRealtime(persisted.notifications);
        cursor = followers.at(-1)!.id;
        this.logger.log({
          event: "shop_activity_fanout_batch_completed",
          eventId: event.id,
          eventType: event.type,
          sellerId: event.sellerId,
          productId: event.productId,
          voucherId: event.voucherId,
          batchSize: followers.length,
          notificationsCreated: persisted.notifications.length,
          emailDeliveriesCreated: persisted.emailDeliveriesCreated,
          digestItemsCreated: persisted.digestItemsCreated,
          cursor,
          attempt: event.attempts,
        });
      }
    } catch (error) {
      if (error instanceof ShopActivityLeaseLostError) {
        this.logger.warn({
          event: "shop_activity_fanout_lease_lost",
          eventId: event.id,
        });
      } else {
        await this.handleFailure(event, error);
      }
    }
    return true;
  }

  private async persistBatch(
    event: {
      id: string;
      type: ShopActivityEventType;
      sellerId: string;
      productId: string | null;
      voucherId: string | null;
      sellerName: string;
      entityTitle: string;
      entitySlug: string;
      occurredAt: Date;
      emailFanoutEnabled: boolean;
    },
    followers: Array<{
      id: string;
      followerId: string;
      emailEnabled: boolean;
      follower: {
        email: string;
        emailVerified: boolean;
        status: UserStatus;
        deletedAt: Date | null;
      };
    }>,
  ) {
    const content = this.notificationContent(event);
    const candidates = followers.map((follow) => ({
      id: randomUUID(),
      follow,
    }));

    return this.prisma.$transaction(async (tx) => {
      await tx.userNotification.createMany({
        data: candidates.map(({ id, follow }) => ({
          id,
          userId: follow.followerId,
          type: content.type,
          title: content.title,
          message: content.message,
          href: `/products/${event.entitySlug}`,
          entityType: content.entityType,
          entityId: content.entityId,
          priority: UserNotificationPriority.NORMAL,
          dedupeKey: `shop-activity:${event.id}:${follow.followerId}`,
          metadata: {
            eventId: event.id,
            sellerId: event.sellerId,
            productId: event.productId,
            voucherId: event.voucherId,
          },
        })),
        skipDuplicates: true,
      });

      const emailFollowers = event.emailFanoutEnabled
        ? followers.filter(
            (follow) =>
              follow.emailEnabled &&
              follow.follower.emailVerified &&
              follow.follower.status === UserStatus.active &&
              !follow.follower.deletedAt &&
              this.hasUsableEmail(follow.follower.email),
          )
        : [];
      const digestWindow = this.digestWindow(new Date());
      const emailRows = emailFollowers.map((follow) => ({
        id: randomUUID(),
        userId: follow.followerId,
        type: UserEmailDeliveryType.SHOP_ACTIVITY_DIGEST,
        entityType: "SELLER",
        entityId: event.sellerId,
        payload: {
          version: 2,
          sellerId: event.sellerId,
          sellerName: event.sellerName,
          windowStartedAt: digestWindow.windowStartedAt.toISOString(),
          deliverAfter: digestWindow.deliverAfter.toISOString(),
        },
        idempotencyKey: this.digestIdempotencyKey(
          follow.followerId,
          event.sellerId,
          digestWindow.windowStartedAt,
        ),
        status: UserEmailDeliveryStatus.PENDING,
        nextAttemptAt: digestWindow.deliverAfter,
      }));
      const emailResult = emailRows.length
        ? await tx.userEmailDelivery.createMany({
            data: emailRows,
            skipDuplicates: true,
          })
        : { count: 0 };
      let digestItemsCreated = 0;
      if (emailRows.length) {
        const deliveries = await tx.userEmailDelivery.findMany({
          where: {
            idempotencyKey: {
              in: emailRows.map((row) => row.idempotencyKey),
            },
            type: UserEmailDeliveryType.SHOP_ACTIVITY_DIGEST,
            status: UserEmailDeliveryStatus.PENDING,
          },
          select: { id: true, userId: true },
        });
        const deliveryByUserId = new Map(
          deliveries.map((delivery) => [delivery.userId, delivery.id]),
        );
        const digestItems = emailFollowers.flatMap((follow) => {
          const deliveryId = deliveryByUserId.get(follow.followerId);
          return deliveryId
            ? [
                {
                  deliveryId,
                  userId: follow.followerId,
                  eventId: event.id,
                  type: event.type,
                  sellerId: event.sellerId,
                  productId: event.productId,
                  voucherId: event.voucherId,
                  entityTitle: event.entityTitle,
                  entitySlug: event.entitySlug,
                  occurredAt: event.occurredAt,
                },
              ]
            : [];
        });
        if (digestItems.length) {
          const result = await tx.shopFollowEmailDigestItem.createMany({
            data: digestItems,
            skipDuplicates: true,
          });
          digestItemsCreated = result.count;
        }
      }

      const progress = await tx.shopActivityEvent.updateMany({
        where: {
          id: event.id,
          status: ShopActivityEventStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: {
          lastProcessedFollowId: followers.at(-1)!.id,
          processedCount: { increment: followers.length },
          lockedAt: new Date(),
        },
      });
      if (progress.count !== 1) throw new ShopActivityLeaseLostError();

      const notifications = await tx.userNotification.findMany({
        where: { id: { in: candidates.map((candidate) => candidate.id) } },
        select: { id: true, userId: true, createdAt: true },
      });
      return {
        notifications,
        emailDeliveriesCreated: emailResult.count,
        digestItemsCreated,
      };
    });
  }

  private hasUsableEmail(value: string) {
    const email = value.trim();
    return email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  private digestWindow(now: Date) {
    const windowMs =
      this.integerConfig("SHOP_FOLLOW_EMAIL_DIGEST_WINDOW_MINUTES", 10, 1, 60) *
      60_000;
    const windowStartedAt = new Date(
      Math.floor(now.getTime() / windowMs) * windowMs,
    );
    return {
      windowStartedAt,
      deliverAfter: new Date(windowStartedAt.getTime() + windowMs),
    };
  }

  private digestIdempotencyKey(
    userId: string,
    sellerId: string,
    windowStartedAt: Date,
  ) {
    return `shop-digest:${userId}:${sellerId}:${windowStartedAt.getTime()}`.slice(
      0,
      191,
    );
  }

  private notificationContent(event: {
    type: ShopActivityEventType;
    productId: string | null;
    voucherId: string | null;
    sellerName: string;
    entityTitle: string;
  }) {
    if (event.type === ShopActivityEventType.SHOP_NEW_PRODUCT) {
      return {
        type: UserNotificationType.SHOP_NEW_PRODUCT,
        title: `${event.sellerName} vừa đăng sản phẩm mới`,
        message: event.entityTitle,
        entityType: "PRODUCT",
        entityId: event.productId,
      };
    }
    return {
      type: UserNotificationType.SHOP_NEW_VOUCHER,
      title: `${event.sellerName} vừa có ưu đãi mới`,
      message: `Voucher ${event.entityTitle} đã sẵn sàng.`,
      entityType: "VOUCHER",
      entityId: event.voucherId,
    };
  }

  private async finish(eventId: string) {
    const finished = await this.prisma.shopActivityEvent.updateMany({
      where: {
        id: eventId,
        status: ShopActivityEventStatus.PROCESSING,
        lockedBy: this.workerId,
      },
      data: {
        status: ShopActivityEventStatus.SUCCEEDED,
        completedAt: new Date(),
        lastError: null,
        lockedAt: null,
        lockedBy: null,
      },
    });
    if (finished.count !== 1) throw new ShopActivityLeaseLostError();
    this.logger.log({
      event: "shop_activity_fanout_succeeded",
      eventId,
    });
  }

  private async handleFailure(
    event: {
      id: string;
      type: ShopActivityEventType;
      attempts: number;
      maxAttempts: number;
    },
    error: unknown,
  ) {
    const reason = this.safeError(error);
    if (event.attempts < event.maxAttempts) {
      const nextAttemptAt = new Date(
        Date.now() + this.retryDelayMs(event.attempts),
      );
      await this.prisma.shopActivityEvent.updateMany({
        where: {
          id: event.id,
          status: ShopActivityEventStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: {
          status: ShopActivityEventStatus.PENDING,
          nextAttemptAt,
          lastError: reason,
          lockedAt: null,
          lockedBy: null,
        },
      });
      this.logger.warn({
        event: "shop_activity_fanout_retry_scheduled",
        eventId: event.id,
        eventType: event.type,
        attempt: event.attempts,
        nextAttemptAt,
        reason,
      });
      return;
    }

    await this.prisma.shopActivityEvent.updateMany({
      where: {
        id: event.id,
        status: ShopActivityEventStatus.PROCESSING,
        lockedBy: this.workerId,
      },
      data: {
        status: ShopActivityEventStatus.FAILED,
        lastError: reason,
        lockedAt: null,
        lockedBy: null,
      },
    });
    this.logger.error({
      event: "shop_activity_fanout_exhausted",
      eventId: event.id,
      eventType: event.type,
      attempt: event.attempts,
      maxAttempts: event.maxAttempts,
      reason,
    });
  }

  private schedule(delayMs: number) {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), delayMs);
    this.timer.unref?.();
  }

  private async tick() {
    if (this.stopped) return;
    this.activeRun = this.processOnce();
    try {
      await this.activeRun;
    } catch (error) {
      this.logger.error({
        event: "shop_activity_worker_poll_failed",
        reason: this.safeError(error),
      });
    } finally {
      this.activeRun = undefined;
      this.schedule(this.pollIntervalMs());
    }
  }

  private isEnabled() {
    const value = this.config
      .get<string>("SHOP_ACTIVITY_WORKER_ENABLED")
      ?.trim()
      .toLowerCase();
    if (value) return value === "true";
    return this.config.get<string>("NODE_ENV") !== "test";
  }

  private pollIntervalMs() {
    return this.integerConfig(
      "SHOP_ACTIVITY_POLL_INTERVAL_MS",
      DEFAULT_POLL_INTERVAL_MS,
      500,
      300_000,
    );
  }

  private eventBatchSize() {
    return this.integerConfig(
      "SHOP_ACTIVITY_EVENT_BATCH_SIZE",
      DEFAULT_EVENT_BATCH_SIZE,
      1,
      100,
    );
  }

  private followerBatchSize() {
    return this.integerConfig(
      "SHOP_ACTIVITY_FOLLOWER_BATCH_SIZE",
      DEFAULT_FOLLOWER_BATCH_SIZE,
      50,
      500,
    );
  }

  private leaseTimeoutMs() {
    return this.integerConfig(
      "SHOP_ACTIVITY_LEASE_TIMEOUT_MS",
      DEFAULT_LEASE_TIMEOUT_MS,
      30_000,
      30 * 60_000,
    );
  }

  private retryDelayMs(attempt: number) {
    const base = this.integerConfig(
      "SHOP_ACTIVITY_BASE_RETRY_DELAY_MS",
      DEFAULT_BASE_RETRY_DELAY_MS,
      1_000,
      24 * 60 * 60_000,
    );
    const maximum = this.integerConfig(
      "SHOP_ACTIVITY_MAX_RETRY_DELAY_MS",
      DEFAULT_MAX_RETRY_DELAY_MS,
      base,
      7 * 24 * 60 * 60_000,
    );
    return Math.min(base * 2 ** Math.max(0, attempt - 1), maximum);
  }

  private integerConfig(
    key: string,
    fallback: number,
    minimum: number,
    maximum: number,
  ) {
    const value = Number(this.config.get<string>(key));
    return Number.isSafeInteger(value) && value >= minimum && value <= maximum
      ? value
      : fallback;
  }

  private safeError(error: unknown) {
    return (error instanceof Error ? error.message : "Unknown error")
      .replace(
        /(pass(?:word)?|secret|token|authorization)\s*[:=]\s*[^\s,;]+/gi,
        "$1=[REDACTED]",
      )
      .slice(0, MAX_ERROR_LENGTH);
  }
}
