import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { UserEmailDeliveryStatus } from "@prisma/client";
import { hostname } from "os";
import { randomUUID } from "crypto";
import { MailService } from "../auth/mail.service";
import { PrismaService } from "../prisma/prisma.service";

const BACKOFF = [60_000, 300_000, 900_000];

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
    let count = 0;
    const concurrency = this.integer(
      "USER_EMAIL_DELIVERY_WORKER_CONCURRENCY",
      2,
      1,
      10,
    );
    for (let i = 0; i < rows.length; i += concurrency) {
      const results = await Promise.all(
        rows
          .slice(i, i + concurrency)
          .map((row) => this.claimAndSend(row, now, stale)),
      );
      count += results.filter(Boolean).length;
    }
    return count;
  }

  private async claimAndSend(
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
    if (claim.count !== 1) return false;
    const delivery = await this.prisma.userEmailDelivery.findUnique({
      where: { id: row.id },
      include: {
        user: {
          select: {
            email: true,
            fullName: true,
            username: true,
            deletedAt: true,
            status: true,
          },
        },
      },
    });
    if (!delivery) return true;
    if (delivery.user.deletedAt || !delivery.user.email)
      return this.finish(
        delivery.id,
        UserEmailDeliveryStatus.SKIPPED,
        "RECIPIENT_UNAVAILABLE",
      );
    if (!this.mail.isConfigured())
      return this.finish(
        delivery.id,
        UserEmailDeliveryStatus.SKIPPED,
        "MAIL_NOT_CONFIGURED",
      );
    const payload = (delivery.payload ?? {}) as {
      title?: string;
      message?: string;
      href?: string | null;
    };
    if (!payload.title || !payload.message)
      return this.finish(
        delivery.id,
        UserEmailDeliveryStatus.FAILED,
        "PAYLOAD_INVALID",
      );
    try {
      await this.mail.sendNotificationEmail({
        to: delivery.user.email,
        name: delivery.user.fullName ?? delivery.user.username,
        subject: payload.title,
        heading: payload.title,
        intro: "Cập nhật mới từ PHODEV.STORE.",
        body: payload.message,
        ctaUrl: payload.href ?? undefined,
      });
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
      this.logger.log({
        event: "user_email_delivery_sent",
        deliveryId: delivery.id,
      });
    } catch (error) {
      const attempts = delivery.attempts;
      const max = this.integer("USER_EMAIL_DELIVERY_MAX_ATTEMPTS", 3, 1, 10);
      const reason = this.safeError(error);
      if (attempts < max)
        await this.prisma.userEmailDelivery.updateMany({
          where: {
            id: delivery.id,
            status: UserEmailDeliveryStatus.PROCESSING,
            lockedBy: this.workerId,
          },
          data: {
            status: UserEmailDeliveryStatus.PENDING,
            nextAttemptAt: new Date(Date.now() + this.backoff(attempts)),
            lastError: reason,
            lockedAt: null,
            lockedBy: null,
          },
        });
      else
        await this.finish(delivery.id, UserEmailDeliveryStatus.FAILED, reason);
    }
    return true;
  }

  private finish(id: string, status: UserEmailDeliveryStatus, reason: string) {
    return this.prisma.userEmailDelivery
      .updateMany({
        where: {
          id,
          status: UserEmailDeliveryStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: { status, lastError: reason, lockedAt: null, lockedBy: null },
      })
      .then(() => true);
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
