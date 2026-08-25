import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, R2CleanupBucket, R2CleanupJobStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { R2CleanupBulkRetryDto } from './dto/r2-cleanup-bulk-retry.dto';
import { R2CleanupJobQueryDto } from './dto/r2-cleanup-job-query.dto';
import { R2CleanupQueueService } from './r2-cleanup-queue.service';

const DEFAULT_LEASE_TIMEOUT_MS = 120_000;

@Injectable()
export class R2CleanupOperationsService {
  private readonly logger = new Logger(R2CleanupOperationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly queueService: R2CleanupQueueService,
  ) {}

  async summary() {
    const now = new Date();
    const failed24hSince = new Date(now.getTime() - 24 * 60 * 60 * 1_000);
    const failed7dSince = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1_000);
    const staleBefore = new Date(now.getTime() - this.leaseTimeoutMs());
    const [grouped, derivedRows] = await Promise.all([
      this.prisma.r2CleanupJob.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      this.prisma.$queryRaw<
        Array<{
          failedLast24h: bigint | number | null;
          failedLast7d: bigint | number | null;
          retryScheduled: bigint | number | null;
          processingStale: bigint | number | null;
          oldestPendingAt: Date | null;
        }>
      >(Prisma.sql`
        SELECT
          SUM(CASE WHEN status = 'FAILED' AND completed_at >= ${failed24hSince} THEN 1 ELSE 0 END) AS failedLast24h,
          SUM(CASE WHEN status = 'FAILED' AND completed_at >= ${failed7dSince} THEN 1 ELSE 0 END) AS failedLast7d,
          SUM(CASE WHEN status = 'PENDING' AND attempts > 0 THEN 1 ELSE 0 END) AS retryScheduled,
          SUM(CASE WHEN status = 'PROCESSING' AND (locked_at IS NULL OR locked_at <= ${staleBefore}) THEN 1 ELSE 0 END) AS processingStale,
          MIN(CASE WHEN status = 'PENDING' THEN created_at ELSE NULL END) AS oldestPendingAt
        FROM r2_cleanup_jobs
      `),
    ]);

    const counts = Object.fromEntries(
      Object.values(R2CleanupJobStatus).map((status) => [status, 0]),
    ) as Record<R2CleanupJobStatus, number>;
    for (const row of grouped) counts[row.status] = row._count.id;

    const derived = derivedRows[0];
    const oldestPendingAt = derived?.oldestPendingAt ?? null;
    return {
      counts,
      total: Object.values(counts).reduce((sum, count) => sum + count, 0),
      failedLast24h: Number(derived?.failedLast24h ?? 0),
      failedLast7d: Number(derived?.failedLast7d ?? 0),
      retryScheduled: Number(derived?.retryScheduled ?? 0),
      processingStale: Number(derived?.processingStale ?? 0),
      oldestPendingAt,
      oldestPendingAgeSeconds: oldestPendingAt
        ? Math.max(
            0,
            Math.floor((now.getTime() - oldestPendingAt.getTime()) / 1_000),
          )
        : null,
      generatedAt: now,
    };
  }

  async jobs(query: R2CleanupJobQueryDto) {
    this.assertDateRange(query.createdFrom, query.createdTo, 'created');
    this.assertDateRange(query.updatedFrom, query.updatedTo, 'updated');
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = this.jobWhere(query);
    const sortBy = query.sortBy ?? 'updatedAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const [items, total] = await Promise.all([
      this.prisma.r2CleanupJob.findMany({
        where,
        orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.r2CleanupJob.count({ where }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items: items.map((job) => this.serialize(job)),
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  async job(id: string) {
    const job = await this.prisma.r2CleanupJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundException('Không tìm thấy tác vụ dọn dẹp R2.');
    return this.serialize(job);
  }

  async retryFailed(actorId: string, id: string) {
    this.logger.log({
      event: 'r2_cleanup_manual_retry_requested',
      actorId,
      jobId: id,
    });
    try {
      const job = await this.transitionFailedJob(actorId, id, 'single');
      this.logger.log({
        event: 'r2_cleanup_manual_retry_enqueued',
        actorId,
        jobId: id,
        manualRetryCount: job.manualRetryCount,
      });
      return this.serialize(job);
    } catch (error) {
      this.logger.warn({
        event: 'r2_cleanup_manual_retry_rejected',
        actorId,
        jobId: id,
        reason: error instanceof Error ? error.message : 'UNKNOWN_ERROR',
      });
      throw error;
    }
  }

  async retryFailedBulk(actorId: string, dto: R2CleanupBulkRetryDto) {
    const acceptedIds: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const id of dto.ids) {
      try {
        await this.transitionFailedJob(actorId, id, 'bulk');
        acceptedIds.push(id);
      } catch (error) {
        if (
          error instanceof NotFoundException ||
          error instanceof ConflictException
        ) {
          skipped.push({ id, reason: error.message });
          continue;
        }
        throw error;
      }
    }

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'admin.r2_cleanup.bulk_retry',
        entityType: 'r2_cleanup_job',
        metadata: {
          requestedCount: dto.ids.length,
          acceptedCount: acceptedIds.length,
          skippedCount: skipped.length,
          requestedIds: dto.ids,
          acceptedIds,
          skipped,
        },
      },
    });
    this.logger.log({
      event: 'r2_cleanup_bulk_retry',
      actorId,
      requestedCount: dto.ids.length,
      acceptedCount: acceptedIds.length,
      skippedCount: skipped.length,
    });
    return {
      requestedCount: dto.ids.length,
      acceptedCount: acceptedIds.length,
      skippedCount: skipped.length,
      acceptedIds,
      skipped,
    };
  }

  private async transitionFailedJob(
    actorId: string,
    id: string,
    source: 'single' | 'bulk',
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.r2CleanupJob.findUnique({
          where: { id },
          select: {
            id: true,
            status: true,
            logicalBucket: true,
            storageKey: true,
            attempts: true,
            manualRetryCount: true,
          },
        });
        if (!current) {
          throw new NotFoundException('Không tìm thấy tác vụ dọn dẹp R2.');
        }
        if (current.status !== R2CleanupJobStatus.FAILED) {
          throw new ConflictException(
            `Chỉ tác vụ FAILED mới có thể thử lại. Trạng thái hiện tại: ${current.status}.`,
          );
        }

        const transitioned = await tx.r2CleanupJob.updateMany({
          where: { id, status: R2CleanupJobStatus.FAILED },
          data: {
            status: R2CleanupJobStatus.PENDING,
            attempts: 0,
            nextAttemptAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            completedAt: null,
            dedupeKey: this.queueService.dedupeKeyFor(
              current.logicalBucket,
              current.storageKey,
            ),
            manualRetryCount: { increment: 1 },
            lastManualRetryAt: new Date(),
            lastManualRetryBy: actorId,
          },
        });
        if (transitioned.count !== 1) {
          throw new ConflictException(
            'Tác vụ đã được xử lý bởi một yêu cầu khác.',
          );
        }

        const updated = await tx.r2CleanupJob.findUniqueOrThrow({
          where: { id },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'admin.r2_cleanup.retry',
            entityType: 'r2_cleanup_job',
            entityId: id,
            metadata: {
              source,
              previousStatus: current.status,
              newStatus: updated.status,
              previousAttempts: current.attempts,
              attemptsResetTo: updated.attempts,
              manualRetryCount: updated.manualRetryCount,
            },
          },
        });
        return updated;
      });
    } catch (error) {
      if (this.isUniqueConflict(error)) {
        throw new ConflictException(
          'Đã có một tác vụ dọn dẹp đang hoạt động cho object này.',
        );
      }
      throw error;
    }
  }

  private jobWhere(query: R2CleanupJobQueryDto): Prisma.R2CleanupJobWhereInput {
    return {
      ...(query.status ? { status: query.status } : {}),
      ...(query.bucket ? { logicalBucket: query.bucket } : {}),
      ...(query.reason?.trim()
        ? { reason: { contains: query.reason.trim() } }
        : {}),
      ...(query.createdFrom || query.createdTo
        ? {
            createdAt: {
              ...(query.createdFrom
                ? { gte: new Date(query.createdFrom) }
                : {}),
              ...(query.createdTo ? { lte: new Date(query.createdTo) } : {}),
            },
          }
        : {}),
      ...(query.updatedFrom || query.updatedTo
        ? {
            updatedAt: {
              ...(query.updatedFrom
                ? { gte: new Date(query.updatedFrom) }
                : {}),
              ...(query.updatedTo ? { lte: new Date(query.updatedTo) } : {}),
            },
          }
        : {}),
    };
  }

  private assertDateRange(
    from: string | undefined,
    to: string | undefined,
    label: string,
  ) {
    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException(`${label}From phải trước ${label}To.`);
    }
  }

  private serialize(job: {
    id: string;
    logicalBucket: R2CleanupBucket;
    storageKey: string;
    entityType: string;
    entityId: string | null;
    reason: string;
    status: R2CleanupJobStatus;
    attempts: number;
    maxAttempts: number;
    nextAttemptAt: Date;
    lockedAt: Date | null;
    lastError: string | null;
    completedAt: Date | null;
    manualRetryCount: number;
    lastManualRetryAt: Date | null;
    lastManualRetryBy: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: job.id,
      logicalBucket: job.logicalBucket,
      storageKey: job.storageKey,
      entityType: job.entityType,
      entityId: job.entityId,
      reason: job.reason,
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      nextAttemptAt: job.nextAttemptAt,
      lockedAt: job.lockedAt,
      lastError: job.lastError
        ? this.queueService.safeErrorMessage(job.lastError)
        : null,
      completedAt: job.completedAt,
      manualRetryCount: job.manualRetryCount,
      lastManualRetryAt: job.lastManualRetryAt,
      lastManualRetryBy: job.lastManualRetryBy,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }

  private leaseTimeoutMs() {
    const value = Number(
      this.configService.get<string>('R2_CLEANUP_LEASE_TIMEOUT_MS'),
    );
    return Number.isSafeInteger(value) && value >= 30_000 && value <= 1_800_000
      ? value
      : DEFAULT_LEASE_TIMEOUT_MS;
  }

  private isUniqueConflict(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
