import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { R2CleanupJobStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { hostname } from 'os';
import { PrismaService } from '../prisma/prisma.service';
import { R2CleanupQueueService } from './r2-cleanup-queue.service';
import { R2CleanupAlertService } from './r2-cleanup-alert.service';
import { R2ObjectReferenceService } from './r2-object-reference.service';
import { StorageService } from './storage.service';

const DEFAULT_POLL_INTERVAL_MS = 5_000;
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_CONCURRENCY = 2;
const DEFAULT_LEASE_TIMEOUT_MS = 120_000;
const DEFAULT_BASE_RETRY_DELAY_MS = 30_000;
const DEFAULT_MAX_RETRY_DELAY_MS = 3_600_000;

@Injectable()
export class R2CleanupWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(R2CleanupWorker.name);
  private readonly workerId = `${hostname()}:${process.pid}:${randomUUID()}`;
  private timer?: ReturnType<typeof setTimeout>;
  private activeRun?: Promise<number>;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly storageService: StorageService,
    private readonly referenceService: R2ObjectReferenceService,
    private readonly queueService: R2CleanupQueueService,
    private readonly alertService: R2CleanupAlertService,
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
    const staleBefore = new Date(now.getTime() - this.leaseTimeoutMs());
    const candidates = await this.prisma.r2CleanupJob.findMany({
      where: {
        OR: [
          {
            status: R2CleanupJobStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: R2CleanupJobStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: staleBefore } }],
          },
        ],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: this.batchSize(),
      select: { id: true, status: true },
    });

    let claimed = 0;
    for (let index = 0; index < candidates.length; index += this.concurrency()) {
      const results = await Promise.all(
        candidates
          .slice(index, index + this.concurrency())
          .map((candidate) => this.claimAndProcess(candidate, now, staleBefore)),
      );
      claimed += results.filter(Boolean).length;
    }
    return claimed;
  }

  private async claimAndProcess(
    candidate: { id: string; status: R2CleanupJobStatus },
    now: Date,
    staleBefore: Date,
  ) {
    const claim = await this.prisma.r2CleanupJob.updateMany({
      where: {
        id: candidate.id,
        OR: [
          {
            status: R2CleanupJobStatus.PENDING,
            nextAttemptAt: { lte: now },
          },
          {
            status: R2CleanupJobStatus.PROCESSING,
            OR: [{ lockedAt: null }, { lockedAt: { lte: staleBefore } }],
          },
        ],
      },
      data: {
        status: R2CleanupJobStatus.PROCESSING,
        attempts: { increment: 1 },
        lockedAt: now,
        lockedBy: this.workerId,
      },
    });
    if (claim.count !== 1) return false;

    const job = await this.prisma.r2CleanupJob.findUnique({
      where: { id: candidate.id },
    });
    if (!job) return true;

    this.logger.log({
      event: 'r2_cleanup_claimed',
      jobId: job.id,
      logicalBucket: job.logicalBucket,
      storageKey: job.storageKey,
      attempt: job.attempts,
      recoveredStaleLease: candidate.status === R2CleanupJobStatus.PROCESSING,
    });

    try {
      const referenced = await this.referenceService.isReferenced({
        logicalBucket: job.logicalBucket,
        key: job.storageKey,
      });
      if (referenced) {
        await this.finish(job.id, R2CleanupJobStatus.SKIPPED_REFERENCED, {
          lastError: 'CURRENT_DB_REFERENCE_EXISTS',
        });
        this.logger.warn({
          event: 'r2_cleanup_skipped_referenced',
          jobId: job.id,
          logicalBucket: job.logicalBucket,
          storageKey: job.storageKey,
          attempt: job.attempts,
        });
        return true;
      }

      await this.storageService.deleteObject(
        this.storageService.resolveBucket(job.logicalBucket),
        job.storageKey,
      );
      await this.finish(job.id, R2CleanupJobStatus.SUCCEEDED, {
        lastError: null,
      });
      this.logger.log({
        event: 'r2_cleanup_succeeded',
        jobId: job.id,
        logicalBucket: job.logicalBucket,
        storageKey: job.storageKey,
        attempt: job.attempts,
      });
    } catch (error) {
      if (this.isMissingObject(error)) {
        await this.finish(job.id, R2CleanupJobStatus.SUCCEEDED, {
          lastError: null,
        });
        this.logger.log({
          event: 'r2_cleanup_succeeded',
          jobId: job.id,
          logicalBucket: job.logicalBucket,
          storageKey: job.storageKey,
          attempt: job.attempts,
          alreadyMissing: true,
        });
        return true;
      }
      await this.handleFailure(job, error);
    }
    return true;
  }

  private async handleFailure(
    job: { id: string; logicalBucket: string; storageKey: string; attempts: number; maxAttempts: number },
    error: unknown,
  ) {
    const reason = this.queueService.safeErrorMessage(error);
    const retryable = this.isRetryable(error);
    if (retryable && job.attempts < job.maxAttempts) {
      const nextAttemptAt = new Date(
        Date.now() + this.retryDelayMs(job.attempts),
      );
      await this.prisma.r2CleanupJob.updateMany({
        where: {
          id: job.id,
          status: R2CleanupJobStatus.PROCESSING,
          lockedBy: this.workerId,
        },
        data: {
          status: R2CleanupJobStatus.PENDING,
          nextAttemptAt,
          lastError: reason,
          lockedAt: null,
          lockedBy: null,
        },
      });
      this.logger.warn({
        event: 'r2_cleanup_retry_scheduled',
        jobId: job.id,
        logicalBucket: job.logicalBucket,
        storageKey: job.storageKey,
        attempt: job.attempts,
        nextAttemptAt,
        reason,
      });
      return;
    }

    await this.finish(job.id, R2CleanupJobStatus.FAILED, {
      lastError: reason,
    });
    this.logger.error({
      event: 'r2_cleanup_exhausted',
      jobId: job.id,
      logicalBucket: job.logicalBucket,
      storageKey: job.storageKey,
      attempt: job.attempts,
      maxAttempts: job.maxAttempts,
      retryable,
      reason,
    });
    await this.alertService.handleTerminalFailure(job.id);
  }

  private async finish(
    id: string,
    status:
      | typeof R2CleanupJobStatus.SUCCEEDED
      | typeof R2CleanupJobStatus.FAILED
      | typeof R2CleanupJobStatus.SKIPPED_REFERENCED,
    data: { lastError: string | null },
  ) {
    await this.prisma.r2CleanupJob.updateMany({
      where: {
        id,
        status: R2CleanupJobStatus.PROCESSING,
        lockedBy: this.workerId,
      },
      data: {
        status,
        lastError: data.lastError,
        completedAt: new Date(),
        lockedAt: null,
        lockedBy: null,
        dedupeKey: null,
      },
    });
  }

  private isMissingObject(error: unknown) {
    const candidate = error as {
      name?: string;
      code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    return (
      candidate.name === 'NoSuchKey' ||
      candidate.code === 'NoSuchKey' ||
      candidate.code === 'NotFound' ||
      candidate.$metadata?.httpStatusCode === 404
    );
  }

  private isRetryable(error: unknown) {
    const candidate = error as {
      name?: string;
      code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    const status = candidate.$metadata?.httpStatusCode;
    if (status === 401 || status === 403) return false;
    if (typeof status === 'number') return status === 429 || status >= 500;
    if (
      ['AccessDenied', 'InvalidAccessKeyId', 'SignatureDoesNotMatch'].includes(
        candidate.name ?? candidate.code ?? '',
      )
    ) return false;
    return true;
  }

  private retryDelayMs(attempt: number) {
    return Math.min(
      this.baseRetryDelayMs() * 2 ** Math.max(0, attempt - 1),
      this.maxRetryDelayMs(),
    );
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
        event: 'r2_cleanup_worker_poll_failed',
        reason: this.queueService.safeErrorMessage(error),
      });
    } finally {
      this.activeRun = undefined;
      this.schedule(this.pollIntervalMs());
    }
  }

  private isEnabled() {
    if (this.configService.get<string>('R2_CLEANUP_CLI_MODE') === 'true') {
      return false;
    }
    return (
      this.configService
        .get<string>('R2_CLEANUP_WORKER_ENABLED')
        ?.trim()
        .toLowerCase() === 'true'
    );
  }

  private pollIntervalMs() {
    return this.integerConfig('R2_CLEANUP_POLL_INTERVAL_MS', DEFAULT_POLL_INTERVAL_MS, 500, 300_000);
  }
  private batchSize() {
    return this.integerConfig('R2_CLEANUP_BATCH_SIZE', DEFAULT_BATCH_SIZE, 1, 200);
  }
  private concurrency() {
    return this.integerConfig('R2_CLEANUP_WORKER_CONCURRENCY', DEFAULT_CONCURRENCY, 1, 20);
  }
  private leaseTimeoutMs() {
    return this.integerConfig('R2_CLEANUP_LEASE_TIMEOUT_MS', DEFAULT_LEASE_TIMEOUT_MS, 30_000, 30 * 60_000);
  }
  private baseRetryDelayMs() {
    return this.integerConfig('R2_CLEANUP_BASE_RETRY_DELAY_MS', DEFAULT_BASE_RETRY_DELAY_MS, 1_000, 24 * 60 * 60_000);
  }
  private maxRetryDelayMs() {
    const baseDelay = this.baseRetryDelayMs();
    return this.integerConfig(
      'R2_CLEANUP_MAX_RETRY_DELAY_MS',
      Math.max(DEFAULT_MAX_RETRY_DELAY_MS, baseDelay),
      baseDelay,
      7 * 24 * 60 * 60_000,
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
}
