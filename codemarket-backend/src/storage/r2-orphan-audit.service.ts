import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { normalizeDisputeAttachmentMetadata } from '../disputes/attachments/dispute-attachment.metadata';
import { PrismaService } from '../prisma/prisma.service';
import { StorageCleanupService } from './storage-cleanup.service';
import type { StorageListedObject } from './storage.interface';
import { StorageService } from './storage.service';

type OrphanCandidate = StorageListedObject & { bucket: string };

export type R2OrphanAuditOptions = {
  deleteMode?: boolean;
  graceHours?: number;
  batchSize?: number;
  now?: Date;
};

export type R2OrphanAuditSummary = {
  dryRun: boolean;
  graceHours: number;
  batchSize: number;
  scanned: number;
  referenced: number;
  candidateOrphans: number;
  skippedByGracePeriod: number;
  skippedWithoutLastModified: number;
  skippedReferencedAfterScan: number;
  deleted: number;
  failed: number;
  bytesRecoverable: number;
  bytesRecoverableFormatted: string;
};

@Injectable()
export class R2OrphanAuditService {
  private readonly logger = new Logger(R2OrphanAuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly storageService: StorageService,
    private readonly storageCleanupService: StorageCleanupService,
  ) {}

  async run(options: R2OrphanAuditOptions = {}): Promise<R2OrphanAuditSummary> {
    const deleteMode = options.deleteMode === true;
    const graceHours = this.positiveNumber(
      options.graceHours,
      this.configService.get<string>('R2_ORPHAN_CLEANUP_GRACE_HOURS'),
      24,
    );
    const batchSize = Math.floor(
      this.positiveNumber(
        options.batchSize,
        this.configService.get<string>('R2_ORPHAN_CLEANUP_BATCH_SIZE'),
        100,
      ),
    );
    const now = options.now ?? new Date();
    const cutoff = new Date(now.getTime() - graceHours * 60 * 60 * 1000);
    const references = await this.collectReferencedObjects();
    const candidates: OrphanCandidate[] = [];
    const summary: R2OrphanAuditSummary = {
      dryRun: !deleteMode,
      graceHours,
      batchSize,
      scanned: 0,
      referenced: 0,
      candidateOrphans: 0,
      skippedByGracePeriod: 0,
      skippedWithoutLastModified: 0,
      skippedReferencedAfterScan: 0,
      deleted: 0,
      failed: 0,
      bytesRecoverable: 0,
      bytesRecoverableFormatted: '0 Bytes',
    };

    for (const bucket of this.configuredBuckets()) {
      for await (const object of this.listBucket(bucket)) {
        summary.scanned += 1;
        if (references.has(this.identity(bucket, object.key))) {
          summary.referenced += 1;
          continue;
        }
        if (!object.lastModified) {
          summary.skippedWithoutLastModified += 1;
          continue;
        }
        if (object.lastModified > cutoff) {
          summary.skippedByGracePeriod += 1;
          continue;
        }
        candidates.push({ ...object, bucket });
        summary.candidateOrphans += 1;
        summary.bytesRecoverable += object.size;
        this.logger.log(
          JSON.stringify({
            event: 'r2_orphan_candidate',
            dryRun: !deleteMode,
            bucket,
            key: object.key,
            size: object.size,
            lastModified: object.lastModified.toISOString(),
          }),
        );
      }
    }

    if (deleteMode && candidates.length > 0) {
      const refreshedReferences = await this.collectReferencedObjects();
      for (const candidate of candidates.slice(0, batchSize)) {
        if (
          refreshedReferences.has(
            this.identity(candidate.bucket, candidate.key),
          )
        ) {
          summary.skippedReferencedAfterScan += 1;
          continue;
        }
        const deleted = await this.storageCleanupService.safeDeleteObject({
          bucket: candidate.bucket,
          key: candidate.key,
          entityType: 'r2_orphan',
          reason: 'explicit_orphan_cleanup_cli',
        });
        if (deleted) summary.deleted += 1;
        else summary.failed += 1;
      }
    }

    summary.bytesRecoverableFormatted = this.formatBytes(
      summary.bytesRecoverable,
    );

    this.logger.log(
      JSON.stringify({ event: 'r2_orphan_audit_completed', ...summary }),
    );
    return summary;
  }

  async collectReferencedObjects(): Promise<Set<string>> {
    const imagesBucket = this.imagesBucket();
    const filesBucket = this.filesBucket();
    const [
      productImages,
      activeProductFiles,
      sellerProfiles,
      users,
      categories,
      products,
      messages,
      conversationReports,
      disputeComments,
    ] = await Promise.all([
      this.prisma.productImage.findMany({
        select: {
          bucket: true,
          storageKey: true,
          storageDriver: true,
          path: true,
          url: true,
        },
      }),
      this.prisma.productFile.findMany({
        // Historical purchases receive the current active product version in
        // DownloadsService. Inactive rows remain audit history, not live R2 refs.
        where: { isActive: true, deletedAt: null },
        select: {
          bucket: true,
          storageKey: true,
          storageDriver: true,
          path: true,
        },
      }),
      this.prisma.sellerProfile.findMany({
        select: {
          avatarBucket: true,
          avatarStorageKey: true,
          avatarUrl: true,
        },
      }),
      this.prisma.user.findMany({ select: { avatarUrl: true } }),
      this.prisma.category.findMany({ select: { iconUrl: true } }),
      this.prisma.product.findMany({ select: { demoUrl: true } }),
      this.prisma.message.findMany({
        select: {
          conversationId: true,
          imageUrl: true,
          imageBucket: true,
          imageKey: true,
          imageMeta: true,
          isRevoked: true,
        },
      }),
      this.prisma.conversationReport.findMany({
        select: { conversationId: true },
        distinct: ['conversationId'],
      }),
      this.prisma.disputeComment.findMany({ select: { attachments: true } }),
    ]);
    const references = new Set<string>();

    for (const image of productImages) {
      this.addReference(
        references,
        image.bucket ?? imagesBucket,
        image.storageKey ??
          (image.storageDriver === 'r2' ? image.path : undefined),
      );
      this.addTrustedPublicUrlReference(references, image.url);
    }
    for (const file of activeProductFiles) {
      this.addReference(
        references,
        file.bucket ?? filesBucket,
        file.storageKey ??
          (file.storageDriver === 'r2' ? file.path : undefined),
      );
    }
    for (const seller of sellerProfiles) {
      this.addReference(
        references,
        seller.avatarBucket ?? imagesBucket,
        seller.avatarStorageKey,
      );
      this.addTrustedPublicUrlReference(references, seller.avatarUrl);
    }
    for (const user of users) {
      this.addTrustedPublicUrlReference(references, user.avatarUrl);
    }
    for (const category of categories) {
      this.addTrustedPublicUrlReference(references, category.iconUrl);
    }
    for (const product of products) {
      this.addTrustedPublicUrlReference(references, product.demoUrl);
    }

    const reportedConversations = new Set(
      conversationReports.map((report) => report.conversationId),
    );
    for (const message of messages) {
      if (
        message.isRevoked &&
        !reportedConversations.has(message.conversationId)
      ) {
        continue;
      }
      this.addReference(
        references,
        message.imageBucket ?? imagesBucket,
        message.imageKey,
      );
      this.addTrustedPublicUrlReference(references, message.imageUrl);
      for (const image of this.chatImageMetadata(message.imageMeta)) {
        this.addReference(
          references,
          image.bucket ?? imagesBucket,
          image.key,
        );
        this.addTrustedPublicUrlReference(references, image.url);
      }
    }

    for (const comment of disputeComments) {
      for (const attachment of normalizeDisputeAttachmentMetadata(
        comment.attachments,
      )) {
        this.addReference(references, filesBucket, attachment.storageKey);
      }
    }

    return references;
  }

  private async *listBucket(bucket: string) {
    let continuationToken: string | undefined;
    do {
      const page = await this.storageService.listObjects(
        bucket,
        continuationToken,
        1000,
      );
      for (const object of page.objects) yield object;
      if (
        page.continuationToken &&
        page.continuationToken === continuationToken
      ) {
        throw new Error(`R2 listing did not advance for bucket ${bucket}.`);
      }
      continuationToken = page.continuationToken;
    } while (continuationToken);
  }

  private configuredBuckets() {
    return Array.from(new Set([this.imagesBucket(), this.filesBucket()]));
  }

  private imagesBucket() {
    return (
      this.configService.get<string>('R2_IMAGES_BUCKET') ??
      'codemarket-images'
    );
  }

  private filesBucket() {
    return (
      this.configService.get<string>('R2_FILES_BUCKET') ?? 'codemarket-files'
    );
  }

  private addReference(
    references: Set<string>,
    bucket: string | null | undefined,
    key: string | null | undefined,
  ) {
    if (!bucket?.trim() || !key?.trim()) return;
    references.add(this.identity(bucket, key));
  }

  private addTrustedPublicUrlReference(
    references: Set<string>,
    value: string | null | undefined,
  ) {
    const key = this.keyFromTrustedPublicUrl(value);
    if (key) this.addReference(references, this.imagesBucket(), key);
  }

  private keyFromTrustedPublicUrl(value: string | null | undefined) {
    const configuredBase = this.configService.get<string>(
      'R2_PUBLIC_IMAGES_URL',
    );
    if (!value || !configuredBase) return null;

    try {
      const base = new URL(configuredBase);
      const candidate = new URL(value);
      const basePath = `${base.pathname.replace(/\/+$/, '')}/`;
      if (
        candidate.origin !== base.origin ||
        !candidate.pathname.startsWith(basePath)
      ) {
        return null;
      }
      const encodedKey = candidate.pathname.slice(basePath.length);
      return encodedKey ? decodeURIComponent(encodedKey) : null;
    } catch {
      return null;
    }
  }

  private chatImageMetadata(value: unknown) {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const record = item as Record<string, unknown>;
      return [
        {
          bucket:
            typeof record.bucket === 'string' ? record.bucket : undefined,
          key: typeof record.key === 'string' ? record.key : undefined,
          url: typeof record.url === 'string' ? record.url : undefined,
        },
      ];
    });
  }

  private identity(bucket: string, key: string) {
    return `${bucket}\u0000${key}`;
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
