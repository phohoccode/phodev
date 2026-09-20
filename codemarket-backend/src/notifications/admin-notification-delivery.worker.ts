import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AdminNotificationDeliveryStatus } from "@prisma/client";
import { randomUUID } from "crypto";
import { hostname } from "os";
import { MailService } from "../auth/mail.service";
import { DatabaseObservabilityService } from "../common/database/database-observability.service";
import { PrismaService } from "../prisma/prisma.service";

const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_BATCH_SIZE = 10;
const DEFAULT_CONCURRENCY = 2;
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_LOCK_TIMEOUT_MS = 120_000;
const DEFAULT_BACKOFF_MS = [60_000, 300_000, 900_000];
const MAX_ERROR_LENGTH = 1_000;

@Injectable()
export class AdminNotificationDeliveryWorker
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(AdminNotificationDeliveryWorker.name);
  private readonly workerId = `${hostname()}:${process.pid}:${randomUUID()}`;
  private timer?: ReturnType<typeof setTimeout>;
  private activeRun?: Promise<number>;
  private stopped = false;
  private consecutivePollFailures = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    @Optional()
    private readonly databaseObservability?: DatabaseObservabilityService,
  ) {}

  onModuleInit() {
    if (!this.isEnabled()) return;
    this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await this.activeRun;
  }

  async processOnce() {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - this.lockTimeoutMs());
    const candidates = await this.prisma.adminNotificationDelivery.findMany({
      where: {
        OR: [
          {
            status: AdminNotificationDeliveryStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: AdminNotificationDeliveryStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: staleBefore } }],
          },
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: this.batchSize(),
      select: { id: true, status: true },
    });

    let claimed = 0;
    const concurrency = this.concurrency();
    for (let index = 0; index < candidates.length; index += concurrency) {
      const results = await Promise.all(
        candidates
          .slice(index, index + concurrency)
          .map((candidate) =>
            this.claimAndDeliver(candidate, now, staleBefore),
          ),
      );
      claimed += results.filter(Boolean).length;
    }
    return claimed;
  }

  private async claimAndDeliver(
    candidate: {
      id: string;
      status: AdminNotificationDeliveryStatus;
    },
    now: Date,
    staleBefore: Date,
  ) {
    const claim = await this.prisma.adminNotificationDelivery.updateMany({
      where: {
        id: candidate.id,
        OR: [
          {
            status: AdminNotificationDeliveryStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: AdminNotificationDeliveryStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: staleBefore } }],
          },
        ],
      },
      data: {
        status: AdminNotificationDeliveryStatus.PROCESSING,
        attempts: { increment: 1 },
        lockedAt: now,
        lockedBy: this.workerId,
      },
    });
    if (claim.count !== 1) return false;

    if (candidate.status === AdminNotificationDeliveryStatus.PROCESSING) {
      this.logger.warn({
        event: "admin_notification_recovered_stale_job",
        deliveryId: candidate.id,
      });
    }

    const delivery = await this.prisma.adminNotificationDelivery.findUnique({
      where: { id: candidate.id },
      select: {
        id: true,
        eventType: true,
        entityId: true,
        recipient: true,
        subject: true,
        title: true,
        message: true,
        actionUrl: true,
        actionLabel: true,
        attempts: true,
      },
    });
    if (!delivery) return true;

    this.logger.log({
      event: "admin_notification_processing",
      deliveryId: delivery.id,
      eventType: delivery.eventType,
      entityId: delivery.entityId,
      attempt: delivery.attempts,
    });

    if (!delivery.recipient || !delivery.title || !delivery.message) {
      await this.finishSkipped(delivery.id, "DELIVERY_PAYLOAD_INCOMPLETE");
      return true;
    }
    if (!this.mailService.isConfigured()) {
      await this.finishSkipped(delivery.id, "MAIL_NOT_CONFIGURED");
      return true;
    }

    const startedAt = Date.now();
    try {
      await this.mailService.sendNotificationEmail({
        to: delivery.recipient,
        subject: delivery.subject,
        heading: delivery.title,
        intro: "Có một sự kiện mới cần quản trị viên xem xét.",
        body: delivery.message,
        ctaUrl: delivery.actionUrl || undefined,
        ctaLabel: delivery.actionLabel || undefined,
      });

      await this.prisma.adminNotificationDelivery.updateMany({
        where: {
          id: delivery.id,
          status: AdminNotificationDeliveryStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: {
          status: AdminNotificationDeliveryStatus.SENT,
          sentAt: new Date(),
          lastError: null,
          lockedAt: null,
          lockedBy: null,
        },
      });
      this.logger.log({
        event: "admin_notification_sent",
        deliveryId: delivery.id,
        eventType: delivery.eventType,
        entityId: delivery.entityId,
        attempt: delivery.attempts,
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      await this.handleFailure(delivery, error, Date.now() - startedAt);
    }
    return true;
  }

  private async handleFailure(
    delivery: {
      id: string;
      eventType: string;
      entityId: string;
      attempts: number;
    },
    error: unknown,
    durationMs: number,
  ) {
    const reason = this.safeErrorMessage(error);
    const retry =
      this.isRetryable(error) && delivery.attempts < this.maxAttempts();
    if (retry) {
      const nextAttemptAt = new Date(
        Date.now() + this.backoffMs(delivery.attempts),
      );
      await this.prisma.adminNotificationDelivery.updateMany({
        where: {
          id: delivery.id,
          status: AdminNotificationDeliveryStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: {
          status: AdminNotificationDeliveryStatus.PENDING,
          nextAttemptAt,
          lastError: reason,
          lockedAt: null,
          lockedBy: null,
        },
      });
      this.logger.warn({
        event: "admin_notification_retry_scheduled",
        deliveryId: delivery.id,
        eventType: delivery.eventType,
        entityId: delivery.entityId,
        attempt: delivery.attempts,
        nextAttemptAt,
        durationMs,
        reason,
      });
      return;
    }

    await this.prisma.adminNotificationDelivery.updateMany({
      where: {
        id: delivery.id,
        status: AdminNotificationDeliveryStatus.PROCESSING,
        lockedBy: this.workerId,
      },
      data: {
        status: AdminNotificationDeliveryStatus.FAILED,
        lastError: reason,
        lockedAt: null,
        lockedBy: null,
      },
    });
    this.logger.error({
      event: "admin_notification_failed",
      deliveryId: delivery.id,
      eventType: delivery.eventType,
      entityId: delivery.entityId,
      attempt: delivery.attempts,
      durationMs,
      reason,
    });
  }

  private async finishSkipped(deliveryId: string, reason: string) {
    await this.prisma.adminNotificationDelivery.updateMany({
      where: {
        id: deliveryId,
        status: AdminNotificationDeliveryStatus.PROCESSING,
        lockedBy: this.workerId,
      },
      data: {
        status: AdminNotificationDeliveryStatus.SKIPPED,
        lastError: reason,
        lockedAt: null,
        lockedBy: null,
      },
    });
    this.logger.warn({
      event: "admin_notification_skipped",
      deliveryId,
      reason,
    });
  }

  private isRetryable(error: unknown) {
    const candidate = error as { code?: string; responseCode?: number };
    if (typeof candidate.responseCode === "number") {
      if (candidate.responseCode >= 400 && candidate.responseCode < 500) {
        return true;
      }
      if (candidate.responseCode >= 500) return false;
    }
    if (["EAUTH", "EENVELOPE", "EMESSAGE"].includes(candidate.code || "")) {
      return false;
    }
    return true;
  }

  private safeErrorMessage(error: unknown) {
    return (error instanceof Error ? error.message : "Unknown error")
      .replace(/([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)[^@\s/]+@/gi, "$1[REDACTED]@")
      .replace(
        /(pass(?:word)?|secret|token|authorization)\s*[:=]\s*[^\s,;]+/gi,
        "$1=[REDACTED]",
      )
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL_REDACTED]")
      .slice(0, MAX_ERROR_LENGTH);
  }

  private schedule(delayMs: number) {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), delayMs);
    this.timer.unref?.();
  }

  private async tick() {
    if (this.stopped) return;
    this.activeRun = this.processOnce();
    let nextDelay = this.pollIntervalMs();
    try {
      await this.activeRun;
      this.consecutivePollFailures = 0;
    } catch (error) {
      this.consecutivePollFailures += 1;
      nextDelay = this.pollFailureBackoffMs();
      const conversion = this.databaseObservability?.conversionTelemetry(
        error,
        "AdminNotificationDelivery",
        {
          status: "AdminNotificationDeliveryStatus",
          attempts: "Int",
        },
      );
      if (conversion) this.logger.error(conversion);
      this.logger.error({
        event: "admin_notification_worker_poll_failed",
        consecutiveFailures: this.consecutivePollFailures,
        retryInMs: nextDelay,
        reason: conversion
          ? conversion.errorCategory
          : this.safeErrorMessage(error),
      });
    } finally {
      this.activeRun = undefined;
      this.schedule(nextDelay);
    }
  }

  private pollFailureBackoffMs() {
    return Math.min(
      60_000,
      this.pollIntervalMs() * 2 ** Math.min(this.consecutivePollFailures, 5),
    );
  }

  private isEnabled() {
    const configured = this.configService
      .get<string>("ADMIN_NOTIFICATION_WORKER_ENABLED")
      ?.trim()
      .toLowerCase();
    if (configured) return configured === "true";
    return this.configService.get<string>("NODE_ENV") !== "test";
  }

  private pollIntervalMs() {
    return this.integerConfig(
      "ADMIN_NOTIFICATION_POLL_INTERVAL_MS",
      DEFAULT_POLL_INTERVAL_MS,
      500,
      60_000,
    );
  }

  private batchSize() {
    return this.integerConfig(
      "ADMIN_NOTIFICATION_BATCH_SIZE",
      DEFAULT_BATCH_SIZE,
      1,
      100,
    );
  }

  private concurrency() {
    return this.integerConfig(
      "ADMIN_NOTIFICATION_WORKER_CONCURRENCY",
      DEFAULT_CONCURRENCY,
      1,
      10,
    );
  }

  private maxAttempts() {
    return this.integerConfig(
      "ADMIN_NOTIFICATION_MAX_ATTEMPTS",
      DEFAULT_MAX_ATTEMPTS,
      1,
      10,
    );
  }

  private lockTimeoutMs() {
    return this.integerConfig(
      "ADMIN_NOTIFICATION_LOCK_TIMEOUT_MS",
      DEFAULT_LOCK_TIMEOUT_MS,
      30_000,
      30 * 60_000,
    );
  }

  private backoffMs(attempt: number) {
    const configured = this.configService
      .get<string>("ADMIN_NOTIFICATION_RETRY_BACKOFF_MS")
      ?.split(",")
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isSafeInteger(value) && value >= 0);
    const values = configured?.length ? configured : DEFAULT_BACKOFF_MS;
    return values[Math.min(Math.max(attempt - 1, 0), values.length - 1)];
  }

  private integerConfig(
    key: string,
    fallback: number,
    minimum: number,
    maximum: number,
  ) {
    const value = Number(this.configService.get<string>(key));
    return Number.isSafeInteger(value) && value >= minimum && value <= maximum
      ? value
      : fallback;
  }
}
