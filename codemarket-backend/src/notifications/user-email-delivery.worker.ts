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
  Prisma,
  UserEmailDeliveryStatus,
  UserEmailDeliveryType,
  UserStatus,
} from "@prisma/client";
import { MailService } from "../auth/mail.service";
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
type ShopEmailPayload = {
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
type ShopEligibility =
  | { payload: ShopEmailPayload; skipReason?: never }
  | { payload?: never; skipReason: string };

@Injectable()
export class UserEmailDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UserEmailDeliveryWorker.name);
  private readonly workerId = `${hostname()}:${process.pid}:${randomUUID()}`;
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<number>;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly unsubscribe: ShopFollowEmailUnsubscribeService,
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
      select: { id: true, status: true },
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
    row: { id: string; status: UserEmailDeliveryStatus },
    now: Date,
    stale: Date,
  ) {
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
      },
    });
    return claim.count === 1 ? row.id : null;
  }

  private async revalidateShopDeliveries(
    deliveries: DeliveryWithUser[],
    now: Date,
  ) {
    const result = new Map<string, ShopEligibility>();
    const parsed = deliveries
      .filter((delivery) => this.isShopType(delivery.type))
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
      ): item is { delivery: DeliveryWithUser; payload: ShopEmailPayload } =>
        Boolean(item.payload),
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

    try {
      if (shop?.payload) {
        await this.mail.sendShopFollowEmail({
          to: delivery.user.email,
          name: delivery.user.fullName ?? delivery.user.username,
          type: delivery.type as "SHOP_NEW_PRODUCT" | "SHOP_NEW_VOUCHER",
          shopName: shop.payload.sellerName,
          entityTitle: shop.payload.entityTitle,
          href: shop.payload.href,
          unsubscribeToken: this.unsubscribe.createToken(
            delivery.userId,
            shop.payload.sellerId,
          ),
        });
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
        await this.mail.sendNotificationEmail({
          to: delivery.user.email,
          name: delivery.user.fullName ?? delivery.user.username,
          subject: payload.title,
          heading: payload.title,
          intro: "Cập nhật mới từ PHODEV.STORE.",
          body: payload.message,
          ctaUrl: payload.href ?? undefined,
        });
      }
      await this.prisma.userEmailDelivery.updateMany({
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
      this.logResult(delivery, UserEmailDeliveryStatus.SENT);
    } catch (error) {
      const max = this.integer("USER_EMAIL_DELIVERY_MAX_ATTEMPTS", 3, 1, 10);
      const reason = this.safeError(error);
      if (delivery.attempts < max) {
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
          },
        });
        this.logResult(delivery, UserEmailDeliveryStatus.PENDING, reason);
      } else
        await this.finish(delivery, UserEmailDeliveryStatus.FAILED, reason);
    }
    return true;
  }

  private finish(
    delivery: DeliveryWithUser,
    status: UserEmailDeliveryStatus,
    reason: string,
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
        this.logResult(delivery, status, reason);
        return true;
      });
  }

  private parseShopPayload(delivery: DeliveryWithUser) {
    const payload = (delivery.payload ?? {}) as Partial<ShopEmailPayload>;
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
    return payload as ShopEmailPayload;
  }

  private isShopType(type: UserEmailDeliveryType) {
    return (
      type === UserEmailDeliveryType.SHOP_NEW_PRODUCT ||
      type === UserEmailDeliveryType.SHOP_NEW_VOUCHER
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
  ) {
    const payload = (delivery.payload ?? {}) as Partial<ShopEmailPayload>;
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
    });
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
    try {
      await this.active;
    } catch (error) {
      this.logger.error(this.safeError(error));
    } finally {
      this.active = undefined;
      this.schedule(
        this.integer(
          "USER_EMAIL_DELIVERY_POLL_INTERVAL_MS",
          2_000,
          500,
          60_000,
        ),
      );
    }
  }
  private integer(key: string, fallback: number, min: number, max: number) {
    const value = Number(this.config.get<string>(key));
    return Number.isSafeInteger(value) && value >= min && value <= max
      ? value
      : fallback;
  }
}
