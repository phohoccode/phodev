import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  Prisma,
  SellerStatus,
  ShopActivityEventType,
  UserEmailDeliveryStatus,
  UserEmailDeliveryType,
  UserStatus,
} from "@prisma/client";
import { MailService } from "../auth/mail.service";
import { DatabaseObservabilityService } from "../common/database/database-observability.service";
import { PrismaService } from "../prisma/prisma.service";
import { productPublicWhere } from "./shop-activity-event.service";
import { ShopFollowEmailUnsubscribeService } from "./shop-follow-email-unsubscribe.service";

const BACKOFF = [60_000, 300_000, 900_000];
const DELIVERY_WITH_USER = {
  user: {
    select: {
      email: true,
      emailVerified: true,
      fullName: true,
      username: true,
      deletedAt: true,
      status: true,
    },
  },
} satisfies Prisma.UserEmailDeliveryInclude;
type DeliveryWithUser = Prisma.UserEmailDeliveryGetPayload<{
  include: typeof DELIVERY_WITH_USER;
}>;
type ShopSingleEmailPayload = {
  version: 1;
  eventId: string;
  occurredAt: string;
  sellerId: string;
  sellerName: string;
  entityTitle: string;
  entitySlug: string;
  productId: string | null;
  voucherId: string | null;
  href: string;
};
type ShopDigestEnvelope = {
  version: 2;
  sellerId: string;
  sellerName: string;
  windowStartedAt: string;
  deliverAfter: string;
};
type ShopDigestEmailItem = {
  type: "SHOP_NEW_PRODUCT" | "SHOP_NEW_VOUCHER";
  title: string;
  href: string;
};
type ShopDigestEmailPayload = ShopDigestEnvelope & {
  sellerSlug: string;
  items: ShopDigestEmailItem[];
  totalCount: number;
};
type ShopEmailPayload = ShopSingleEmailPayload | ShopDigestEmailPayload;
type ShopEligibility =
  | { payload: ShopEmailPayload; skipReason?: never }
  | { payload?: never; skipReason: string };
type DigestFollowState = {
  delivery: DeliveryWithUser;
  envelope: ShopDigestEnvelope;
  follow: {
    notifyNewProducts: boolean;
    notifyVouchers: boolean;
    newProductsEnabledAt: Date | null;
    vouchersEnabledAt: Date | null;
    createdAt: Date;
    seller: {
      slug: string;
      shopName: string;
      status: SellerStatus;
      deletedAt: Date | null;
    };
  };
  eligibleCount: number;
  items: ShopDigestEmailItem[];
};

@Injectable()
export class UserEmailDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UserEmailDeliveryWorker.name);
  private readonly workerId = `${hostname()}:${process.pid}:${randomUUID()}`;
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<number>;
  private stopped = false;
  private consecutivePollFailures = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly unsubscribe: ShopFollowEmailUnsubscribeService,
    @Optional()
    private readonly databaseObservability?: DatabaseObservabilityService,
  ) {}

  onModuleInit() {
    if (this.enabled()) this.schedule(0);
  }
  async onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await this.active;
  }

  async processOnce() {
    const now = new Date();
    const stale = new Date(
      now.getTime() -
        this.integer(
          "USER_EMAIL_DELIVERY_LOCK_TIMEOUT_MS",
          120_000,
          30_000,
          1_800_000,
        ),
    );
    const rows = await this.prisma.userEmailDelivery.findMany({
      where: {
        OR: [
          {
            status: UserEmailDeliveryStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: UserEmailDeliveryStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: stale } }],
          },
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: this.integer("USER_EMAIL_DELIVERY_BATCH_SIZE", 10, 1, 100),
      select: {
        id: true,
        status: true,
        type: true,
        attempts: true,
        sendStartedAt: true,
        sendAttemptId: true,
        messageId: true,
      },
    });
    const concurrency = this.integer(
      "USER_EMAIL_DELIVERY_WORKER_CONCURRENCY",
      2,
      1,
      10,
    );
    const claimedIds: string[] = [];
    for (let i = 0; i < rows.length; i += concurrency) {
      const claimed = await Promise.all(
        rows
          .slice(i, i + concurrency)
          .map((row) => this.claim(row, now, stale)),
      );
      claimedIds.push(...claimed.filter((id): id is string => Boolean(id)));
    }
    if (!claimedIds.length) return 0;

    const deliveries = await this.prisma.userEmailDelivery.findMany({
      where: {
        id: { in: claimedIds },
        status: UserEmailDeliveryStatus.PROCESSING,
        lockedBy: this.workerId,
      },
      include: DELIVERY_WITH_USER,
    });
    const eligibility = await this.revalidateShopDeliveries(deliveries, now);
    for (let i = 0; i < deliveries.length; i += concurrency) {
      await Promise.all(
        deliveries
          .slice(i, i + concurrency)
          .map((delivery) =>
            this.sendClaimed(delivery, eligibility.get(delivery.id)),
          ),
      );
    }
    return claimedIds.length;
  }

  private async claim(
    row: {
      id: string;
      status: UserEmailDeliveryStatus;
      type: UserEmailDeliveryType;
      attempts?: number;
      sendStartedAt: Date | null;
      sendAttemptId?: string | null;
      messageId?: string | null;
    },
    now: Date,
    stale: Date,
  ) {
    if (
      row.status === UserEmailDeliveryStatus.PROCESSING &&
      row.sendStartedAt &&
      this.isShopType(row.type)
    ) {
      const skipped = await this.prisma.userEmailDelivery.updateMany({
        where: {
          id: row.id,
          status: UserEmailDeliveryStatus.PROCESSING,
          sendStartedAt: { not: null },
          OR: [{ lockedAt: null }, { lockedAt: { lte: stale } }],
        },
        data: {
          status: UserEmailDeliveryStatus.SKIPPED,
          lastError: "AMBIGUOUS_SEND_OUTCOME",
          lockedAt: null,
          lockedBy: null,
        },
      });
      if (skipped.count === 1) {
        this.logger.warn({
          event: "shop_email_ambiguous_send_skipped",
          deliveryId: row.id,
          deliveryType: row.type,
          attempt: row.attempts,
          attemptId: row.sendAttemptId,
          messageId: row.messageId,
          sendStarted: true,
          finalStatus: UserEmailDeliveryStatus.SKIPPED,
        });
      }
      return null;
    }

    const claim = await this.prisma.userEmailDelivery.updateMany({
      where: {
        id: row.id,
        OR: [
          {
            status: UserEmailDeliveryStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: UserEmailDeliveryStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: stale } }],
          },
        ],
      },
      data: {
        status: UserEmailDeliveryStatus.PROCESSING,
        attempts: { increment: 1 },
        lockedAt: now,
        lockedBy: this.workerId,
        sendStartedAt: null,
        sendAttemptId: null,
      },
    });
    return claim.count === 1 ? row.id : null;
  }

  private async revalidateShopDeliveries(
    deliveries: DeliveryWithUser[],
    now: Date,
  ) {
    const result = await this.revalidateDigestDeliveries(
      deliveries.filter(
        (delivery) =>
          delivery.type === UserEmailDeliveryType.SHOP_ACTIVITY_DIGEST,
      ),
      now,
    );
    const parsed = deliveries
      .filter((delivery) => this.isLegacyShopType(delivery.type))
      .map((delivery) => ({
        delivery,
        payload: this.parseShopPayload(delivery),
      }));
    for (const item of parsed) {
      if (!item.payload)
        result.set(item.delivery.id, { skipReason: "PAYLOAD_INVALID" });
    }
    const valid = parsed.filter(
      (
        item,
      ): item is {
        delivery: DeliveryWithUser;
        payload: ShopSingleEmailPayload;
      } => Boolean(item.payload),
    );
    if (!valid.length) return result;

    const follows = await this.prisma.shopFollow.findMany({
      where: {
        OR: valid.map(({ delivery, payload }) => ({
          followerId: delivery.userId,
          sellerId: payload.sellerId,
        })),
      },
      select: {
        followerId: true,
        sellerId: true,
        notifyNewProducts: true,
        notifyVouchers: true,
        newProductsEnabledAt: true,
        vouchersEnabledAt: true,
        emailEnabled: true,
        createdAt: true,
      },
    });
    const followByKey = new Map(
      follows.map((follow) => [
        `${follow.followerId}:${follow.sellerId}`,
        follow,
      ]),
    );
    const productIds = valid
      .filter(
        ({ delivery, payload }) =>
          delivery.type === UserEmailDeliveryType.SHOP_NEW_PRODUCT &&
          Boolean(payload.productId),
      )
      .map(({ payload }) => payload.productId!);
    const voucherIds = valid
      .filter(
        ({ delivery, payload }) =>
          delivery.type === UserEmailDeliveryType.SHOP_NEW_VOUCHER &&
          Boolean(payload.voucherId),
      )
      .map(({ payload }) => payload.voucherId!);
    const [products, vouchers] = await Promise.all([
      productIds.length
        ? this.prisma.product.findMany({
            where: { ...productPublicWhere(), id: { in: productIds } },
            select: { id: true },
          })
        : [],
      voucherIds.length
        ? this.prisma.coupon.findMany({
            where: {
              id: { in: voucherIds },
              deletedAt: null,
              isActive: true,
              isPublic: true,
              AND: [
                { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
                { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
              ],
              product: productPublicWhere(),
            },
            select: { id: true },
          })
        : [],
    ]);
    const publicProductIds = new Set(products.map((product) => product.id));
    const activeVoucherIds = new Set(vouchers.map((voucher) => voucher.id));

    for (const { delivery, payload } of valid) {
      const follow = followByKey.get(`${delivery.userId}:${payload.sellerId}`);
      let skipReason: string | undefined;
      if (!follow) skipReason = "SHOP_UNFOLLOWED";
      else if (!follow.emailEnabled) skipReason = "SHOP_EMAIL_DISABLED";
      else if (
        delivery.type === UserEmailDeliveryType.SHOP_NEW_PRODUCT &&
        !follow.notifyNewProducts
      )
        skipReason = "SHOP_PRODUCT_NOTIFICATIONS_DISABLED";
      else if (
        delivery.type === UserEmailDeliveryType.SHOP_NEW_PRODUCT &&
        (!follow.newProductsEnabledAt ||
          follow.newProductsEnabledAt > new Date(payload.occurredAt))
      )
        skipReason = "SHOP_PRODUCT_NOT_ENABLED_AT_EVENT";
      else if (
        delivery.type === UserEmailDeliveryType.SHOP_NEW_VOUCHER &&
        !follow.notifyVouchers
      )
        skipReason = "SHOP_VOUCHER_NOTIFICATIONS_DISABLED";
      else if (
        delivery.type === UserEmailDeliveryType.SHOP_NEW_VOUCHER &&
        (!follow.vouchersEnabledAt ||
          follow.vouchersEnabledAt > new Date(payload.occurredAt))
      )
        skipReason = "SHOP_VOUCHER_NOT_ENABLED_AT_EVENT";
      else if (follow.createdAt > new Date(payload.occurredAt))
        skipReason = "EVENT_STALE";
      else if (
        delivery.user.deletedAt ||
        delivery.user.status !== UserStatus.active ||
        !delivery.user.emailVerified ||
        !this.hasUsableEmail(delivery.user.email)
      )
        skipReason = "RECIPIENT_EMAIL_UNAVAILABLE";
      else if (
        delivery.type === UserEmailDeliveryType.SHOP_NEW_PRODUCT &&
        (!payload.productId || !publicProductIds.has(payload.productId))
      )
        skipReason = "ENTITY_UNAVAILABLE";
      else if (
        delivery.type === UserEmailDeliveryType.SHOP_NEW_VOUCHER &&
        (!payload.voucherId || !activeVoucherIds.has(payload.voucherId))
      )
        skipReason = "ENTITY_UNAVAILABLE";
      result.set(delivery.id, skipReason ? { skipReason } : { payload });
    }
    return result;
  }

  private async revalidateDigestDeliveries(
    deliveries: DeliveryWithUser[],
    now: Date,
  ) {
    const result = new Map<string, ShopEligibility>();
    if (!deliveries.length) return result;

    const parsed = deliveries.map((delivery) => ({
      delivery,
      envelope: this.parseDigestEnvelope(delivery),
    }));
    for (const item of parsed) {
      if (!item.envelope)
        result.set(item.delivery.id, { skipReason: "PAYLOAD_INVALID" });
    }
    const valid = parsed.filter(
      (
        item,
      ): item is {
        delivery: DeliveryWithUser;
        envelope: ShopDigestEnvelope;
      } => Boolean(item.envelope),
    );
    if (!valid.length) return result;

    const follows = await this.prisma.shopFollow.findMany({
      where: {
        OR: valid.map(({ delivery, envelope }) => ({
          followerId: delivery.userId,
          sellerId: envelope.sellerId,
        })),
      },
      select: {
        followerId: true,
        sellerId: true,
        notifyNewProducts: true,
        notifyVouchers: true,
        newProductsEnabledAt: true,
        vouchersEnabledAt: true,
        emailEnabled: true,
        createdAt: true,
        seller: {
          select: {
            slug: true,
            shopName: true,
            status: true,
            deletedAt: true,
          },
        },
      },
    });
    const followByKey = new Map(
      follows.map((follow) => [
        `${follow.followerId}:${follow.sellerId}`,
        follow,
      ]),
    );
    const activeByDeliveryId = new Map<string, DigestFollowState>();
    for (const { delivery, envelope } of valid) {
      const follow = followByKey.get(`${delivery.userId}:${envelope.sellerId}`);
      let skipReason: string | undefined;
      if (!follow) skipReason = "SHOP_UNFOLLOWED";
      else if (!follow.emailEnabled) skipReason = "SHOP_EMAIL_DISABLED";
      else if (
        delivery.user.deletedAt ||
        delivery.user.status !== UserStatus.active ||
        !delivery.user.emailVerified ||
        !this.hasUsableEmail(delivery.user.email)
      )
        skipReason = "RECIPIENT_EMAIL_UNAVAILABLE";
      else if (
        follow.seller.deletedAt ||
        follow.seller.status !== SellerStatus.approved
      )
        skipReason = "SHOP_UNAVAILABLE";

      if (skipReason || !follow) {
        result.set(delivery.id, { skipReason: skipReason! });
        continue;
      }
      activeByDeliveryId.set(delivery.id, {
        delivery,
        envelope,
        follow,
        eligibleCount: 0,
        items: [],
      });
    }
    if (!activeByDeliveryId.size) return result;

    const itemLimit = this.integer(
      "SHOP_FOLLOW_EMAIL_DIGEST_ITEM_LIMIT",
      8,
      1,
      20,
    );
    const batchSize = this.integer(
      "SHOP_FOLLOW_EMAIL_DIGEST_REVALIDATION_BATCH_SIZE",
      500,
      50,
      1_000,
    );
    let cursor: string | undefined;
    while (true) {
      const rows = await this.prisma.shopFollowEmailDigestItem.findMany({
        where: {
          deliveryId: { in: Array.from(activeByDeliveryId.keys()) },
          ...(cursor ? { id: { gt: cursor } } : {}),
        },
        orderBy: { id: "asc" },
        take: batchSize,
        select: {
          id: true,
          deliveryId: true,
          type: true,
          sellerId: true,
          productId: true,
          voucherId: true,
          entityTitle: true,
          entitySlug: true,
          occurredAt: true,
        },
      });
      if (!rows.length) break;

      const productIds = rows.flatMap((item) =>
        item.type === ShopActivityEventType.SHOP_NEW_PRODUCT && item.productId
          ? [item.productId]
          : [],
      );
      const voucherIds = rows.flatMap((item) =>
        item.type === ShopActivityEventType.SHOP_NEW_VOUCHER && item.voucherId
          ? [item.voucherId]
          : [],
      );
      const [products, vouchers] = await Promise.all([
        productIds.length
          ? this.prisma.product.findMany({
              where: { ...productPublicWhere(), id: { in: productIds } },
              select: { id: true, title: true, slug: true },
            })
          : [],
        voucherIds.length
          ? this.prisma.coupon.findMany({
              where: {
                id: { in: voucherIds },
                deletedAt: null,
                isActive: true,
                isPublic: true,
                AND: [
                  { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
                  { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
                ],
                product: productPublicWhere(),
              },
              select: {
                id: true,
                code: true,
                name: true,
                product: { select: { slug: true } },
              },
            })
          : [],
      ]);
      const productById = new Map(
        products.map((item) => [item.id, item] as const),
      );
      const voucherById = new Map(
        vouchers.map((item) => [item.id, item] as const),
      );

      for (const item of rows) {
        const state = activeByDeliveryId.get(item.deliveryId);
        if (!state || item.sellerId !== state.envelope.sellerId) continue;
        if (state.follow.createdAt > item.occurredAt) continue;

        let presentation: ShopDigestEmailItem | undefined;
        if (item.type === ShopActivityEventType.SHOP_NEW_PRODUCT) {
          const product = item.productId
            ? productById.get(item.productId)
            : undefined;
          if (
            state.follow.notifyNewProducts &&
            state.follow.newProductsEnabledAt &&
            state.follow.newProductsEnabledAt <= item.occurredAt &&
            product
          ) {
            presentation = {
              type: "SHOP_NEW_PRODUCT",
              title: product.title,
              href: `/products/${product.slug}`,
            };
          }
        } else {
          const voucher = item.voucherId
            ? voucherById.get(item.voucherId)
            : undefined;
          if (
            state.follow.notifyVouchers &&
            state.follow.vouchersEnabledAt &&
            state.follow.vouchersEnabledAt <= item.occurredAt &&
            voucher
          ) {
            presentation = {
              type: "SHOP_NEW_VOUCHER",
              title: voucher.name?.trim() || voucher.code,
              href: `/products/${voucher.product.slug}`,
            };
          }
        }
        if (!presentation) continue;
        state.eligibleCount += 1;
        if (state.items.length < itemLimit) state.items.push(presentation);
      }

      cursor = rows.at(-1)!.id;
      if (rows.length < batchSize) break;
    }

    for (const state of activeByDeliveryId.values()) {
      if (!state.eligibleCount) {
        result.set(state.delivery.id, {
          skipReason: "NO_ELIGIBLE_DIGEST_ITEMS",
        });
        continue;
      }
      result.set(state.delivery.id, {
        payload: {
          ...state.envelope,
          sellerName: state.follow.seller.shopName,
          sellerSlug: state.follow.seller.slug,
          items: state.items,
          totalCount: state.eligibleCount,
        },
      });
    }
    return result;
  }

  private async sendClaimed(
    delivery: DeliveryWithUser,
    shop?: ShopEligibility,
  ) {
    if (shop?.skipReason) {
      return this.finish(
        delivery,
        shop.skipReason === "PAYLOAD_INVALID"
          ? UserEmailDeliveryStatus.FAILED
          : UserEmailDeliveryStatus.SKIPPED,
        shop.skipReason,
      );
    }
    if (
      delivery.user.deletedAt ||
      delivery.user.status !== UserStatus.active ||
      !this.hasUsableEmail(delivery.user.email)
    ) {
      return this.finish(
        delivery,
        UserEmailDeliveryStatus.SKIPPED,
        "RECIPIENT_UNAVAILABLE",
      );
    }
    if (!this.mail.isConfigured()) {
      return this.finish(
        delivery,
        UserEmailDeliveryStatus.SKIPPED,
        "MAIL_NOT_CONFIGURED",
      );
    }

    const messageId = delivery.messageId ?? this.stableMessageId(delivery.id);
    const sendAttemptId = randomUUID();
    let sendStarted = false;
    const beforeSend = async () => {
      const claimed = await this.prisma.userEmailDelivery.updateMany({
        where: {
          id: delivery.id,
          status: UserEmailDeliveryStatus.PROCESSING,
          lockedBy: this.workerId,
          sendStartedAt: null,
        },
        data: {
          sendStartedAt: new Date(),
          sendAttemptId,
          messageId,
        },
      });
      if (claimed.count !== 1) throw new Error("EMAIL_DELIVERY_LEASE_LOST");
      sendStarted = true;
      this.logger.log({
        event: "user_email_delivery_send_started",
        deliveryId: delivery.id,
        deliveryType: delivery.type,
        attempt: delivery.attempts,
        sendAttemptId,
        messageId,
      });
    };

    try {
      let smtpResult;
      if (shop?.payload && shop.payload.version === 2) {
        smtpResult = await this.mail.sendShopFollowDigestEmail(
          {
            to: delivery.user.email,
            name: delivery.user.fullName ?? delivery.user.username,
            shopName: shop.payload.sellerName,
            sellerSlug: shop.payload.sellerSlug,
            items: shop.payload.items,
            totalCount: shop.payload.totalCount,
            unsubscribeToken: this.unsubscribe.createToken(
              delivery.userId,
              shop.payload.sellerId,
            ),
          },
          { messageId, beforeSend },
        );
      } else if (shop?.payload) {
        const payload = shop.payload as ShopSingleEmailPayload;
        smtpResult = await this.mail.sendShopFollowEmail(
          {
            to: delivery.user.email,
            name: delivery.user.fullName ?? delivery.user.username,
            type: delivery.type as "SHOP_NEW_PRODUCT" | "SHOP_NEW_VOUCHER",
            shopName: payload.sellerName,
            entityTitle: payload.entityTitle,
            href: payload.href,
            unsubscribeToken: this.unsubscribe.createToken(
              delivery.userId,
              payload.sellerId,
            ),
          },
          { messageId, beforeSend },
        );
      } else {
        const payload = (delivery.payload ?? {}) as {
          title?: string;
          message?: string;
          href?: string | null;
        };
        if (!payload.title || !payload.message) {
          return this.finish(
            delivery,
            UserEmailDeliveryStatus.FAILED,
            "PAYLOAD_INVALID",
          );
        }
        smtpResult = await this.mail.sendNotificationEmail(
          {
            to: delivery.user.email,
            name: delivery.user.fullName ?? delivery.user.username,
            subject: payload.title,
            heading: payload.title,
            intro: "Cập nhật mới từ PHODEV.STORE.",
            body: payload.message,
            ctaUrl: payload.href ?? undefined,
          },
          { messageId, beforeSend },
        );
      }
      if (!smtpResult.acceptedCount && smtpResult.rejectedCount) {
        throw Object.assign(new Error("SMTP_RECIPIENT_REJECTED"), {
          deliveryOutcome: "NOT_ACCEPTED" as const,
        });
      }
      const completed = await this.prisma.userEmailDelivery.updateMany({
        where: {
          id: delivery.id,
          status: UserEmailDeliveryStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: {
          status: UserEmailDeliveryStatus.SENT,
          sentAt: new Date(),
          lockedAt: null,
          lockedBy: null,
          lastError: null,
        },
      });
      if (completed.count !== 1) throw new Error("EMAIL_DELIVERY_LEASE_LOST");
      this.logResult(delivery, UserEmailDeliveryStatus.SENT, undefined, {
        sendStarted,
        sendAttemptId,
        messageId,
        acceptedCount: smtpResult.acceptedCount,
        rejectedCount: smtpResult.rejectedCount,
      });
    } catch (error) {
      const max = this.integer("USER_EMAIL_DELIVERY_MAX_ATTEMPTS", 3, 1, 10);
      const reason = this.safeError(error);
      if (
        sendStarted &&
        this.isShopType(delivery.type) &&
        !this.isDefinitelyNotAccepted(error)
      ) {
        await this.finish(
          delivery,
          UserEmailDeliveryStatus.SKIPPED,
          "AMBIGUOUS_SEND_OUTCOME",
          { sendStarted, sendAttemptId, messageId },
        );
      } else if (delivery.attempts < max) {
        await this.prisma.userEmailDelivery.updateMany({
          where: {
            id: delivery.id,
            status: UserEmailDeliveryStatus.PROCESSING,
            lockedBy: this.workerId,
          },
          data: {
            status: UserEmailDeliveryStatus.PENDING,
            nextAttemptAt: new Date(
              Date.now() + this.backoff(delivery.attempts),
            ),
            lastError: reason,
            lockedAt: null,
            lockedBy: null,
            ...(this.isDefinitelyNotAccepted(error)
              ? { sendStartedAt: null, sendAttemptId: null }
              : {}),
          },
        });
        this.logResult(delivery, UserEmailDeliveryStatus.PENDING, reason, {
          sendStarted,
          sendAttemptId: sendStarted ? sendAttemptId : undefined,
          messageId: sendStarted ? messageId : undefined,
        });
      } else
        await this.finish(delivery, UserEmailDeliveryStatus.FAILED, reason, {
          sendStarted,
          sendAttemptId: sendStarted ? sendAttemptId : undefined,
          messageId: sendStarted ? messageId : undefined,
        });
    }
    return true;
  }

  private finish(
    delivery: DeliveryWithUser,
    status: UserEmailDeliveryStatus,
    reason: string,
    metadata?: {
      sendStarted?: boolean;
      sendAttemptId?: string;
      messageId?: string;
    },
  ) {
    return this.prisma.userEmailDelivery
      .updateMany({
        where: {
          id: delivery.id,
          status: UserEmailDeliveryStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: { status, lastError: reason, lockedAt: null, lockedBy: null },
      })
      .then(() => {
        this.logResult(delivery, status, reason, metadata);
        return true;
      });
  }

  private parseShopPayload(delivery: DeliveryWithUser) {
    const payload = (delivery.payload ?? {}) as Partial<ShopSingleEmailPayload>;
    const occurredAt =
      typeof payload.occurredAt === "string"
        ? new Date(payload.occurredAt)
        : null;
    if (
      payload.version !== 1 ||
      typeof payload.eventId !== "string" ||
      !payload.eventId ||
      typeof payload.sellerId !== "string" ||
      !payload.sellerId ||
      typeof payload.sellerName !== "string" ||
      typeof payload.entityTitle !== "string" ||
      typeof payload.entitySlug !== "string" ||
      typeof payload.href !== "string" ||
      payload.href !== `/products/${payload.entitySlug}` ||
      !occurredAt ||
      Number.isNaN(occurredAt.getTime())
    )
      return null;
    return payload as ShopSingleEmailPayload;
  }

  private parseDigestEnvelope(delivery: DeliveryWithUser) {
    const payload = (delivery.payload ?? {}) as Partial<ShopDigestEnvelope>;
    const windowStartedAt =
      typeof payload.windowStartedAt === "string"
        ? new Date(payload.windowStartedAt)
        : null;
    const deliverAfter =
      typeof payload.deliverAfter === "string"
        ? new Date(payload.deliverAfter)
        : null;
    if (
      payload.version !== 2 ||
      typeof payload.sellerId !== "string" ||
      !payload.sellerId ||
      typeof payload.sellerName !== "string" ||
      !windowStartedAt ||
      Number.isNaN(windowStartedAt.getTime()) ||
      !deliverAfter ||
      Number.isNaN(deliverAfter.getTime()) ||
      deliverAfter <= windowStartedAt ||
      delivery.entityType !== "SELLER" ||
      delivery.entityId !== payload.sellerId
    )
      return null;
    return payload as ShopDigestEnvelope;
  }

  private isLegacyShopType(type: UserEmailDeliveryType) {
    return (
      type === UserEmailDeliveryType.SHOP_NEW_PRODUCT ||
      type === UserEmailDeliveryType.SHOP_NEW_VOUCHER
    );
  }

  private isShopType(type: UserEmailDeliveryType) {
    return (
      this.isLegacyShopType(type) ||
      type === UserEmailDeliveryType.SHOP_ACTIVITY_DIGEST
    );
  }
  private hasUsableEmail(value: string) {
    const email = value.trim();
    return email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
  private logResult(
    delivery: DeliveryWithUser,
    status: UserEmailDeliveryStatus,
    reason?: string,
    metadata?: {
      sendStarted?: boolean;
      sendAttemptId?: string;
      messageId?: string;
      acceptedCount?: number;
      rejectedCount?: number;
    },
  ) {
    const payload = (delivery.payload ?? {}) as {
      eventId?: string;
      sellerId?: string;
      productId?: string | null;
      voucherId?: string | null;
    };
    this.logger.log({
      event: "user_email_delivery_result",
      deliveryId: delivery.id,
      type: delivery.type,
      eventId: payload.eventId,
      sellerId: payload.sellerId,
      productId: payload.productId,
      voucherId: payload.voucherId,
      attempt: delivery.attempts,
      status,
      skipReason: reason,
      sendStarted: metadata?.sendStarted ?? Boolean(delivery.sendStartedAt),
      sendAttemptId: metadata?.sendAttemptId ?? delivery.sendAttemptId,
      messageId: metadata?.messageId ?? delivery.messageId,
      acceptedCount: metadata?.acceptedCount,
      rejectedCount: metadata?.rejectedCount,
      smtpResult:
        metadata?.acceptedCount !== undefined ||
        metadata?.rejectedCount !== undefined
          ? {
              acceptedCount: metadata.acceptedCount,
              rejectedCount: metadata.rejectedCount,
            }
          : undefined,
    });
  }
  private stableMessageId(deliveryId: string) {
    const configured = this.config
      .get<string>("MAIL_MESSAGE_ID_DOMAIN")
      ?.trim()
      .toLowerCase();
    let domain = configured;
    if (!domain) {
      try {
        domain = new URL(
          this.config.get<string>("FRONTEND_URL") ?? "https://phodev.store",
        ).hostname;
      } catch {
        domain = "phodev.store";
      }
    }
    const safeDomain = domain.replace(/[^a-z0-9.-]/g, "") || "phodev.store";
    const safeId = deliveryId.replace(/[^a-zA-Z0-9._-]/g, "");
    return `<user-email-delivery.${safeId}@${safeDomain}>`;
  }
  private backoff(attempt: number) {
    const configured = this.config
      .get<string>("USER_EMAIL_DELIVERY_RETRY_BACKOFF_MS")
      ?.split(",")
      .map(Number)
      .filter(Number.isFinite);
    const values = configured?.length ? configured : BACKOFF;
    return values[Math.min(attempt - 1, values.length - 1)];
  }
  private safeError(error: unknown) {
    return (error instanceof Error ? error.message : "Unknown error")
      .replace(
        /(pass(?:word)?|secret|token|authorization)\s*[:=]\s*[^\s,;]+/gi,
        "$1=[REDACTED]",
      )
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL_REDACTED]")
      .slice(0, 1000);
  }
  private isDefinitelyNotAccepted(error: unknown) {
    return (
      typeof error === "object" &&
      error !== null &&
      "deliveryOutcome" in error &&
      error.deliveryOutcome === "NOT_ACCEPTED"
    );
  }
  private enabled() {
    const value = this.config.get<string>("USER_EMAIL_DELIVERY_WORKER_ENABLED");
    return value
      ? value.toLowerCase() === "true"
      : this.config.get<string>("NODE_ENV") !== "test";
  }
  private schedule(delay: number) {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), delay);
    this.timer.unref?.();
  }
  private async tick() {
    if (this.stopped) return;
    this.active = this.processOnce();
    let nextDelay = this.pollIntervalMs();
    try {
      await this.active;
      this.consecutivePollFailures = 0;
    } catch (error) {
      this.consecutivePollFailures += 1;
      nextDelay = this.pollFailureBackoffMs();
      const conversion = this.databaseObservability?.conversionTelemetry(
        error,
        "UserEmailDelivery",
        {
          type: "UserEmailDeliveryType",
          status: "UserEmailDeliveryStatus",
          attempts: "Int",
        },
      );
      if (conversion) this.logger.error(conversion);
      this.logger.error({
        event: "user_email_delivery_worker_poll_failed",
        consecutiveFailures: this.consecutivePollFailures,
        retryInMs: nextDelay,
        reason: conversion ? conversion.errorCategory : this.safeError(error),
      });
    } finally {
      this.active = undefined;
      this.schedule(nextDelay);
    }
  }
  private pollIntervalMs() {
    return this.integer(
      "USER_EMAIL_DELIVERY_POLL_INTERVAL_MS",
      2_000,
      500,
      60_000,
    );
  }
  private pollFailureBackoffMs() {
    return Math.min(
      60_000,
      this.pollIntervalMs() * 2 ** Math.min(this.consecutivePollFailures, 5),
    );
  }
  private integer(key: string, fallback: number, min: number, max: number) {
    const value = Number(this.config.get<string>(key));
    return Number.isSafeInteger(value) && value >= min && value <= max
      ? value
      : fallback;
  }
}
