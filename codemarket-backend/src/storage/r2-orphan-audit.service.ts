import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { R2ObjectReferenceService } from './r2-object-reference.service';
import { StorageCleanupService } from './storage-cleanup.service';
import type {
  StorageBucketKind,
  StorageListedObject,
} from './storage.interface';
import { StorageService } from './storage.service';

export type R2OrphanCandidateReport = {
  logicalBucket: StorageBucketKind;
  key: string;
  size: number;
  lastModified: string | null;
  ageHours: number | null;
  namespace: string;
  reason: 'NO_CURRENT_DB_REFERENCE' | 'UNKNOWN_NAMESPACE';
  referenceCheckResult: 'UNREFERENCED';
  deleteEligible: boolean;
  eligibilityReason:
    | 'ELIGIBLE'
    | 'MISSING_LAST_MODIFIED'
    | 'WITHIN_GRACE_PERIOD'
    | 'OUTSIDE_ALLOWLIST'
    | 'DENYLIST_MATCH'
    | 'UNKNOWN_NAMESPACE'
    | 'DELETE_BATCH_LIMIT_REACHED';
};

export type R2OrphanAuditOptions = {
  deleteMode?: boolean;
  graceHours?: number;
  batchSize?: number;
  prefix?: string;
  allowPrefixes?: string[];
  denyPrefixes?: string[];
  now?: Date;
  onCandidate?: (candidate: R2OrphanCandidateReport) => void | Promise<void>;
};

export type R2OrphanAuditSummary = {
  dryRun: boolean;
  configuredMinimumGraceHours: number;
  graceHours: number;
  batchSize: number;
  prefix: string | null;
  allowPrefixes: string[];
  denyPrefixes: string[];
  scanned: number;
  referenced: number;
  candidateOrphans: number;
  eligibleCandidates: number;
  skippedByGracePeriod: number;
  skippedWithoutLastModified: number;
  skippedOutsideAllowlist: number;
  skippedByDenylist: number;
  skippedUnknownNamespace: number;
  skippedByDeleteBatchLimit: number;
  skippedReferencedAfterScan: number;
  deleted: number;
  failed: number;
  queuedForRetry: number;
  bytesRecoverable: number;
  bytesRecoverableFormatted: string;
};

@Injectable()
export class R2OrphanAuditService {
  private readonly logger = new Logger(R2OrphanAuditService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly storageService: StorageService,
    private readonly storageCleanupService: StorageCleanupService,
    private readonly referenceService: R2ObjectReferenceService,
  ) {}

  async run(options: R2OrphanAuditOptions = {}): Promise<R2OrphanAuditSummary> {
    const deleteMode = options.deleteMode === true;
    const configuredMinimumGraceHours = this.positiveNumber(
      undefined,
      this.configService.get<string>('R2_ORPHAN_CLEANUP_GRACE_HOURS'),
      24,
    );
    const graceHours = Math.max(
      configuredMinimumGraceHours,
      this.positiveNumber(
        options.graceHours,
        undefined,
        configuredMinimumGraceHours,
      ),
    );
    const batchSize = Math.floor(
      this.positiveNumber(
        options.batchSize,
        this.configService.get<string>('R2_ORPHAN_CLEANUP_BATCH_SIZE'),
        100,
      ),
    );
    const prefix = this.normalizePrefix(options.prefix);
    const allowPrefixes = this.normalizePrefixes(options.allowPrefixes);
    const denyPrefixes = this.normalizePrefixes(options.denyPrefixes);
    const now = options.now ?? new Date();
    const cutoff = new Date(now.getTime() - graceHours * 60 * 60 * 1000);
    const summary: R2OrphanAuditSummary = {
      dryRun: !deleteMode,
      configuredMinimumGraceHours,
      graceHours,
      batchSize,
      prefix: prefix || null,
      allowPrefixes,
      denyPrefixes,
      scanned: 0,
      referenced: 0,
      candidateOrphans: 0,
      eligibleCandidates: 0,
      skippedByGracePeriod: 0,
      skippedWithoutLastModified: 0,
      skippedOutsideAllowlist: 0,
      skippedByDenylist: 0,
      skippedUnknownNamespace: 0,
      skippedByDeleteBatchLimit: 0,
      skippedReferencedAfterScan: 0,
      deleted: 0,
      failed: 0,
      queuedForRetry: 0,
      bytesRecoverable: 0,
      bytesRecoverableFormatted: '0 Bytes',
    };

    for (const logicalBucket of this.configuredBuckets()) {
      for await (const page of this.listBucketPages(logicalBucket, prefix)) {
        summary.scanned += page.length;
        if (page.length === 0) continue;
        const references = page.map((object) => ({
          logicalBucket,
          key: object.key,
        }));
        const referenced = await this.referenceService.checkReferences(references);

        for (const object of page) {
          const identity = this.referenceService.identity({
            logicalBucket,
            key: object.key,
          });
          if (referenced.has(identity)) {
            summary.referenced += 1;
            continue;
          }

          summary.candidateOrphans += 1;
          const report = this.candidateReport({
            logicalBucket,
            object,
            now,
            cutoff,
            allowPrefixes,
            denyPrefixes,
            deleteBatchLimitReached:
              deleteMode && summary.deleted + summary.failed >= batchSize,
          });
          this.countEligibility(summary, report);
          if (report.deleteEligible) {
            summary.eligibleCandidates += 1;
            summary.bytesRecoverable += object.size;
          }
          await options.onCandidate?.(report);
          this.logger.log({
            event: 'r2_orphan_candidate',
            dryRun: !deleteMode,
            ...report,
          });

          if (!deleteMode || !report.deleteEligible) continue;

          const referencedNow = await this.referenceService.isReferenced({
            logicalBucket,
            key: object.key,
          });
          if (referencedNow) {
            summary.skippedReferencedAfterScan += 1;
            continue;
          }

          const cleanup = await this.storageCleanupService.cleanupObject({
            bucket: this.storageService.resolveBucket(logicalBucket),
            key: object.key,
            entityType: 'r2_orphan',
            reason: 'explicit_orphan_cleanup_cli',
          });
          if (cleanup.deleted) summary.deleted += 1;
          else {
            summary.failed += 1;
            if (cleanup.queued) summary.queuedForRetry += 1;
          }
        }
      }
    }

    summary.bytesRecoverableFormatted = this.formatBytes(
      summary.bytesRecoverable,
    );
    this.logger.log({ event: 'r2_orphan_audit_completed', ...summary });
    return summary;
  }

  private async *listBucketPages(
    logicalBucket: StorageBucketKind,
    prefix?: string,
  ) {
    const bucket = this.storageService.resolveBucket(logicalBucket);
    let continuationToken: string | undefined;
    do {
      const page = await this.storageService.listObjects(
        bucket,
        continuationToken,
        1_000,
        prefix,
      );
      yield page.objects;
      if (
        page.continuationToken &&
        page.continuationToken === continuationToken
      ) {
        throw new Error(`R2 listing did not advance for bucket ${bucket}.`);
      }
      continuationToken = page.continuationToken;
    } while (continuationToken);
  }

  private candidateReport(input: {
    logicalBucket: StorageBucketKind;
    object: StorageListedObject;
    now: Date;
    cutoff: Date;
    allowPrefixes: string[];
    denyPrefixes: string[];
    deleteBatchLimitReached: boolean;
  }): R2OrphanCandidateReport {
    const namespace = this.namespace(input.logicalBucket, input.object.key);
    const ageHours = input.object.lastModified
      ? Math.max(
          0,
          (input.now.getTime() - input.object.lastModified.getTime()) /
            (60 * 60 * 1_000),
        )
      : null;
    let eligibilityReason: R2OrphanCandidateReport['eligibilityReason'] =
      'ELIGIBLE';
    if (!input.object.lastModified) eligibilityReason = 'MISSING_LAST_MODIFIED';
    else if (input.object.lastModified > input.cutoff) {
      eligibilityReason = 'WITHIN_GRACE_PERIOD';
    } else if (
      input.allowPrefixes.length > 0 &&
      !this.matchesAny(input.object.key, input.allowPrefixes)
    ) eligibilityReason = 'OUTSIDE_ALLOWLIST';
    else if (this.matchesAny(input.object.key, input.denyPrefixes)) {
      eligibilityReason = 'DENYLIST_MATCH';
    } else if (namespace === 'UNKNOWN') eligibilityReason = 'UNKNOWN_NAMESPACE';
    else if (input.deleteBatchLimitReached) {
      eligibilityReason = 'DELETE_BATCH_LIMIT_REACHED';
    }

    return {
      logicalBucket: input.logicalBucket,
      key: input.object.key,
      size: input.object.size,
      lastModified: input.object.lastModified?.toISOString() ?? null,
      ageHours,
      namespace,
      reason:
        namespace === 'UNKNOWN'
          ? 'UNKNOWN_NAMESPACE'
          : 'NO_CURRENT_DB_REFERENCE',
      referenceCheckResult: 'UNREFERENCED',
      deleteEligible: eligibilityReason === 'ELIGIBLE',
      eligibilityReason,
    };
  }

  private countEligibility(
    summary: R2OrphanAuditSummary,
    report: R2OrphanCandidateReport,
  ) {
    switch (report.eligibilityReason) {
      case 'MISSING_LAST_MODIFIED':
        summary.skippedWithoutLastModified += 1;
        break;
      case 'WITHIN_GRACE_PERIOD':
        summary.skippedByGracePeriod += 1;
        break;
      case 'OUTSIDE_ALLOWLIST':
        summary.skippedOutsideAllowlist += 1;
        break;
      case 'DENYLIST_MATCH':
        summary.skippedByDenylist += 1;
        break;
      case 'UNKNOWN_NAMESPACE':
        summary.skippedUnknownNamespace += 1;
        break;
      case 'DELETE_BATCH_LIMIT_REACHED':
        summary.skippedByDeleteBatchLimit += 1;
        break;
    }
  }

  private configuredBuckets(): StorageBucketKind[] {
    return ['PUBLIC_IMAGES', 'PRIVATE_FILES'];
  }

  private namespace(logicalBucket: StorageBucketKind, key: string) {
    if (logicalBucket === 'PUBLIC_IMAGES') {
      if (key.startsWith('products/')) return 'PRODUCT_IMAGE';
      if (key.startsWith('sellers/')) return 'SELLER_AVATAR';
      if (key.startsWith('chat/')) return 'CHAT_IMAGE';
      return 'UNKNOWN';
    }
    if (key.startsWith('products/')) return 'PRODUCT_SOURCE';
    if (key.startsWith('disputes/')) return 'DISPUTE_ATTACHMENT';
    if (key.startsWith('payouts/')) return 'PAYOUT_PAYMENT_PROOF';
    return 'UNKNOWN';
  }

  private normalizePrefixes(values: string[] | undefined) {
    return Array.from(
      new Set(
        (values ?? [])
          .map((value) => this.normalizePrefix(value))
          .filter((value): value is string => Boolean(value)),
      ),
    );
  }

  private normalizePrefix(value: string | undefined) {
    if (!value) return undefined;
    const normalized = value.trim().replace(/^\/+/, '');
    if (!normalized || normalized.includes('..') || normalized.includes('\\')) {
      throw new Error(`Invalid storage prefix: ${value}`);
    }
    return normalized;
  }

  private matchesAny(key: string, prefixes: string[]) {
    return prefixes.some((prefix) => key.startsWith(prefix));
  }

  private positiveNumber(
    provided: number | undefined,
    configured: string | undefined,
    fallback: number,
  ) {
    const value = provided ?? Number(configured ?? fallback);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  private formatBytes(bytes: number) {
    if (bytes <= 0) return '0 Bytes';
    const units = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const unitIndex = Math.min(
      units.length - 1,
      Math.floor(Math.log(bytes) / Math.log(1024)),
    );
    return `${(bytes / 1024 ** unitIndex).toFixed(2)} ${units[unitIndex]}`;
  }
}
