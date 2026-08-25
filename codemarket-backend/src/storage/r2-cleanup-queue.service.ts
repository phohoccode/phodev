import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { StorageCleanupRequest } from './storage-cleanup.service';
import { StorageService } from './storage.service';

const DEFAULT_MAX_ATTEMPTS = 8;
const MAX_ERROR_LENGTH = 1_000;

@Injectable()
export class R2CleanupQueueService {
  private readonly logger = new Logger(R2CleanupQueueService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly storageService: StorageService,
  ) {}

  async enqueue(request: StorageCleanupRequest, originalError?: unknown) {
    const logicalBucket = this.storageService.logicalBucketFor(request.bucket);
    if (!logicalBucket) {
      throw new Error(`Cleanup bucket is not configured: ${request.bucket}`);
    }

    const dedupeKey = this.dedupeKeyFor(logicalBucket, request.key);

    try {
      const job = await this.prisma.r2CleanupJob.create({
        data: {
          logicalBucket,
          storageKey: request.key,
          dedupeKey,
          entityType: request.entityType.slice(0, 100),
          entityId: request.entityId?.slice(0, 191),
          reason: request.reason.slice(0, 191),
          maxAttempts: this.maxAttempts(),
          nextAttemptAt: new Date(),
          lastError: originalError
            ? this.safeErrorMessage(originalError)
            : undefined,
        },
      });
      this.logger.warn({
        event: 'r2_cleanup_queued',
        jobId: job.id,
        logicalBucket,
        storageKey: request.key,
        reason: request.reason,
      });
      return job;
    } catch (error) {
      if (!this.isUniqueConflict(error)) throw error;
      const existing = await this.prisma.r2CleanupJob.findUnique({
        where: { dedupeKey },
      });
      if (!existing) throw error;
      this.logger.log({
        event: 'r2_cleanup_already_queued',
        jobId: existing.id,
        logicalBucket,
        storageKey: request.key,
        status: existing.status,
      });
      return existing;
    }
  }

  safeErrorMessage(error: unknown) {
    return (
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Unknown error'
    )
      .replace(/([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)[^@\s/]+@/gi, '$1[REDACTED]@')
      .replace(
        /(pass(?:word)?|secret|token|authorization|access[_-]?key)\s*[:=]\s*[^\s,;]+/gi,
        '$1=[REDACTED]',
      )
      .replace(
        /([?&](?:x-amz-(?:signature|credential|security-token)|awsaccesskeyid|signature|key-pair-id)=)[^&#\s]+/gi,
        '$1[REDACTED]',
      )
      .slice(0, MAX_ERROR_LENGTH);
  }

  dedupeKeyFor(logicalBucket: string, storageKey: string) {
    return createHash('sha256')
      .update(`DELETE\0${logicalBucket}\0${storageKey}`)
      .digest('hex');
  }

  private maxAttempts() {
    const value = Number(
      this.configService.get<string>('R2_CLEANUP_MAX_ATTEMPTS'),
    );
    return Number.isSafeInteger(value) && value >= 1 && value <= 50
      ? value
      : DEFAULT_MAX_ATTEMPTS;
  }

  private isUniqueConflict(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
