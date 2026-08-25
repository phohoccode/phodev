import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { R2CleanupJobStatus } from '@prisma/client';
import { AdminNotificationService } from '../notifications/admin-notification.service';
import { PrismaService } from '../prisma/prisma.service';

const ALERT_EVENT_TYPE = 'R2_CLEANUP_FAILURE_ALERT';
const DEFAULT_THRESHOLD = 5;
const DEFAULT_WINDOW_MINUTES = 30;
const DEFAULT_COOLDOWN_MINUTES = 60;

@Injectable()
export class R2CleanupAlertService {
  private readonly logger = new Logger(R2CleanupAlertService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly adminNotifications: AdminNotificationService,
  ) {}

  async handleTerminalFailure(triggerJobId: string) {
    if (!this.enabled()) return 'DISABLED' as const;

    try {
      const now = new Date();
      const cooldownMinutes = this.cooldownMinutes();
      const latestAlert = await this.prisma.adminNotificationDelivery.findFirst(
        {
          where: { eventType: ALERT_EVENT_TYPE },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { createdAt: true },
        },
      );
      if (
        latestAlert &&
        now.getTime() - latestAlert.createdAt.getTime() <
          cooldownMinutes * 60 * 1_000
      ) {
        return 'COOLDOWN' as const;
      }

      const windowStart = new Date(
        now.getTime() - this.windowMinutes() * 60 * 1_000,
      );
      const incidentStart =
        latestAlert && latestAlert.createdAt > windowStart
          ? latestAlert.createdAt
          : windowStart;
      const where = {
        status: R2CleanupJobStatus.FAILED,
        completedAt: { gt: incidentStart },
      } as const;
      const [failureCount, recentFailures] = await Promise.all([
        this.prisma.r2CleanupJob.count({ where }),
        this.prisma.r2CleanupJob.findMany({
          where,
          orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
          take: 10,
          select: {
            id: true,
            logicalBucket: true,
            reason: true,
            attempts: true,
            maxAttempts: true,
            completedAt: true,
          },
        }),
      ]);
      const threshold = this.threshold();
      if (failureCount < threshold || recentFailures.length === 0) {
        return 'BELOW_THRESHOLD' as const;
      }

      const latestFailure = recentFailures[0];
      const bucketCounts = recentFailures.reduce<Record<string, number>>(
        (counts, job) => {
          counts[job.logicalBucket] = (counts[job.logicalBucket] ?? 0) + 1;
          return counts;
        },
        {},
      );
      const result = await this.adminNotifications.notify({
        eventType: ALERT_EVENT_TYPE,
        entityId: latestFailure.id,
        idempotencyKey: `admin:r2-cleanup-failed:${latestFailure.id}`,
        subject: `[PHODEV] ${failureCount} tác vụ dọn dẹp R2 thất bại`,
        title: 'Cảnh báo dọn dẹp Cloudflare R2',
        message: [
          `${failureCount} tác vụ mới đã hết số lần thử trong cửa sổ vận hành.`,
          `Ngưỡng cảnh báo: ${threshold}.`,
          `Cửa sổ: ${this.windowMinutes()} phút.`,
          `Tác vụ mới nhất: ${latestFailure.id}.`,
          `Bucket: ${Object.entries(bucketCounts)
            .map(([bucket, count]) => `${bucket}=${count}`)
            .join(', ')}.`,
          'Mở trang vận hành R2 để xem lỗi đã được làm sạch và đưa tác vụ vào hàng đợi lại nếu phù hợp.',
        ].join('\n'),
        actionUrl: '/admin/system/r2-cleanup?status=FAILED',
        actionLabel: 'Xem tác vụ R2',
        metadata: {
          priority: 'HIGH',
          triggerJobId,
          latestFailedJobId: latestFailure.id,
          failureCount,
          threshold,
          windowMinutes: this.windowMinutes(),
          cooldownMinutes,
          sampledJobIds: recentFailures.map((job) => job.id),
          bucketCounts,
        },
      });
      this.logger.warn({
        event: 'r2_cleanup_failure_alert_evaluated',
        triggerJobId,
        latestFailedJobId: latestFailure.id,
        failureCount,
        threshold,
        result: result.status,
        deliveryId: 'deliveryId' in result ? result.deliveryId : undefined,
      });
      return result.status;
    } catch (error) {
      this.logger.error({
        event: 'r2_cleanup_failure_alert_failed',
        triggerJobId,
        reason: this.safeError(error),
      });
      return 'FAILED' as const;
    }
  }

  private enabled() {
    return (
      this.configService
        .get<string>('R2_CLEANUP_ALERT_ENABLED')
        ?.trim()
        .toLowerCase() === 'true'
    );
  }

  private threshold() {
    return this.integerConfig(
      'R2_CLEANUP_ALERT_THRESHOLD',
      DEFAULT_THRESHOLD,
      2,
      1_000,
    );
  }

  private windowMinutes() {
    return this.integerConfig(
      'R2_CLEANUP_ALERT_WINDOW_MINUTES',
      DEFAULT_WINDOW_MINUTES,
      1,
      7 * 24 * 60,
    );
  }

  private cooldownMinutes() {
    return this.integerConfig(
      'R2_CLEANUP_ALERT_COOLDOWN_MINUTES',
      DEFAULT_COOLDOWN_MINUTES,
      1,
      30 * 24 * 60,
    );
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

  private safeError(error: unknown) {
    return (error instanceof Error ? error.message : 'Unknown error')
      .replace(/([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)[^@\s/]+@/gi, '$1[REDACTED]@')
      .replace(
        /(pass(?:word)?|secret|token|authorization|access[_-]?key)\s*[:=]\s*[^\s,;]+/gi,
        '$1=[REDACTED]',
      )
      .replace(
        /([?&](?:x-amz-(?:signature|credential|security-token)|awsaccesskeyid|signature|key-pair-id)=)[^&#\s]+/gi,
        '$1[REDACTED]',
      )
      .slice(0, 1_000);
  }
}
