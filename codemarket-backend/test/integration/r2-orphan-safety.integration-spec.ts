import { ConfigService } from '@nestjs/config';
import { parseR2OrphanAuditCliOptions } from '../../src/storage/r2-orphan-audit-cli-options';
import { R2OrphanAuditService } from '../../src/storage/r2-orphan-audit.service';
import { R2ObjectReferenceService } from '../../src/storage/r2-object-reference.service';
import { StorageCleanupService } from '../../src/storage/storage-cleanup.service';
import { StorageService } from '../../src/storage/storage.service';

describe('R2 orphan scanner safety and pagination', () => {
  const now = new Date('2026-08-25T00:00:00.000Z');
  const old = new Date('2026-08-20T00:00:00.000Z');

  it('keeps CLI dry-run as the absolute default and parses scoped safety flags', () => {
    expect(parseR2OrphanAuditCliOptions([])).toMatchObject({
      deleteMode: false,
      allowPrefixes: [],
      denyPrefixes: [],
    });
    expect(
      parseR2OrphanAuditCliOptions([
        '--delete',
        '--older-than=7d',
        '--prefix=products/',
        '--allow-prefix=products/',
        '--allow-prefix=chat/',
        '--deny-prefix=products/protected/',
        '--report=orphans.json',
      ]),
    ).toEqual({
      deleteMode: true,
      graceHours: 168,
      batchSize: undefined,
      prefix: 'products/',
      allowPrefixes: ['products/', 'chat/'],
      denyPrefixes: ['products/protected/'],
      reportPath: 'orphans.json',
    });
  });

  it('never deletes during dry-run and emits detailed candidate reports', async () => {
    const { service, cleanup } = harness([
      [{ key: 'products/orphan.png', size: 42, lastModified: old }],
      [],
    ]);
    const reports: unknown[] = [];

    const summary = await service.run({
      now,
      onCandidate: (candidate) => {
        reports.push(candidate);
      },
    });

    expect(summary).toMatchObject({
      dryRun: true,
      candidateOrphans: 1,
      eligibleCandidates: 1,
      deleted: 0,
    });
    expect(cleanup.cleanupObject).not.toHaveBeenCalled();
    expect(reports).toEqual([
      expect.objectContaining({
        logicalBucket: 'PUBLIC_IMAGES',
        key: 'products/orphan.png',
        namespace: 'PRODUCT_IMAGE',
        reason: 'NO_CURRENT_DB_REFERENCE',
        referenceCheckResult: 'UNREFERENCED',
        deleteEligible: true,
      }),
    ]);
  });

  it('enforces configured minimum grace even when an override is weaker', async () => {
    const withinConfiguredGrace = new Date('2026-08-24T12:00:00.000Z');
    const { service, cleanup } = harness([
      [
        {
          key: 'products/recent.png',
          size: 42,
          lastModified: withinConfiguredGrace,
        },
      ],
      [],
    ]);

    const summary = await service.run({
      deleteMode: true,
      graceHours: 1,
      now,
    });

    expect(summary.graceHours).toBe(24);
    expect(summary.skippedByGracePeriod).toBe(1);
    expect(cleanup.cleanupObject).not.toHaveBeenCalled();
  });

  it('applies prefix allowlist and lets denylist win', async () => {
    const { service, cleanup } = harness([
      [
        { key: 'products/allowed.png', size: 1, lastModified: old },
        { key: 'products/protected/deny.png', size: 1, lastModified: old },
        { key: 'chat/outside.png', size: 1, lastModified: old },
      ],
      [],
    ]);

    const summary = await service.run({
      deleteMode: true,
      now,
      allowPrefixes: ['products/'],
      denyPrefixes: ['products/protected/'],
    });

    expect(cleanup.cleanupObject).toHaveBeenCalledTimes(1);
    expect(cleanup.cleanupObject).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'products/allowed.png' }),
    );
    expect(summary.skippedByDenylist).toBe(1);
    expect(summary.skippedOutsideAllowlist).toBe(1);
  });

  it('passes an explicit trusted prefix to every R2 bucket listing', async () => {
    const { service, storage } = harness([[], []]);

    await service.run({ now, prefix: 'products/' });

    expect(storage.listObjects).toHaveBeenCalledWith(
      'images',
      undefined,
      1000,
      'products/',
    );
    expect(storage.listObjects).toHaveBeenCalledWith(
      'files',
      undefined,
      1000,
      'products/',
    );
  });

  it('performs a final DB re-check immediately before destructive cleanup', async () => {
    const { service, cleanup, references } = harness([
      [{ key: 'products/referenced-later.png', size: 1, lastModified: old }],
      [],
    ]);
    references.isReferenced.mockResolvedValue(true);

    const summary = await service.run({ deleteMode: true, now });

    expect(summary.skippedReferencedAfterScan).toBe(1);
    expect(cleanup.cleanupObject).not.toHaveBeenCalled();
  });

  it('records a durable retry when an explicit CLI delete fails', async () => {
    const { service, cleanup } = harness([
      [{ key: 'products/provider-failure.png', size: 1, lastModified: old }],
      [],
    ]);
    cleanup.cleanupObject.mockResolvedValue({ deleted: false, queued: true });

    const summary = await service.run({ deleteMode: true, now });

    expect(summary).toMatchObject({ failed: 1, queuedForRetry: 1 });
  });

  it('follows multiple R2 pages without skipping or duplicating candidates', async () => {
    const storage = pagesStorage([
      [{ key: 'products/page-1.png', size: 1, lastModified: old }],
      [{ key: 'products/page-2.png', size: 2, lastModified: old }],
      [],
    ]);
    const { service, references } = harnessWithStorage(storage);

    const summary = await service.run({ now });

    expect(summary).toMatchObject({ scanned: 2, candidateOrphans: 2 });
    expect(references.checkReferences).toHaveBeenCalledTimes(2);
    expect(storage.listObjects).toHaveBeenCalledTimes(4);
  });

  it('finds retained chat metadata beyond the first bounded DB page', async () => {
    const firstPage = Array.from({ length: 500 }, (_, index) => ({
      id: `message-${String(index).padStart(4, '0')}`,
      imageMeta: null,
    }));
    const prisma = {
      productImage: { findMany: jest.fn().mockResolvedValue([]) },
      sellerProfile: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      category: { findMany: jest.fn().mockResolvedValue([]) },
      product: { findMany: jest.fn().mockResolvedValue([]) },
      productFile: { findMany: jest.fn().mockResolvedValue([]) },
      disputeComment: { findMany: jest.fn().mockResolvedValue([]) },
      message: {
        findMany: jest.fn(async (query: any) => {
          if (query.select?.imageKey) return [];
          if (!query.cursor) return firstPage;
          return [
            {
              id: 'message-0500',
              imageMeta: [
                {
                  bucket: 'images',
                  key: 'chat/conversations/c1/boundary.png',
                },
              ],
            },
          ];
        }),
      },
    };
    const config = { get: jest.fn().mockReturnValue(undefined) };
    const storage = {
      resolveBucket: jest.fn((kind: string) =>
        kind === 'PUBLIC_IMAGES' ? 'images' : 'files',
      ),
    };
    const referenceService = new R2ObjectReferenceService(
      prisma as any,
      config as unknown as ConfigService,
      storage as unknown as StorageService,
    );

    const matches = await referenceService.checkReferences([
      {
        logicalBucket: 'PUBLIC_IMAGES',
        key: 'chat/conversations/c1/boundary.png',
      },
    ]);

    expect(matches).toContain(
      'PUBLIC_IMAGES\u0000chat/conversations/c1/boundary.png',
    );
    expect(prisma.message.findMany).toHaveBeenCalledTimes(3);
  });

  it('treats current and historical retained product sources as live private references', async () => {
    const currentKey = 'products/product-1/source-2.0.0.zip';
    const historicalKey = 'products/product-1/source-1.0.0.zip';
    const prisma = {
      productFile: {
        findMany: jest.fn().mockResolvedValue(
          [currentKey, historicalKey].map((key) => ({
            bucket: 'files',
            storageKey: key,
            storageDriver: 'r2',
            path: key,
          })),
        ),
      },
    };
    const config = { get: jest.fn().mockReturnValue(undefined) };
    const storage = {
      resolveBucket: jest.fn((kind: string) =>
        kind === 'PRIVATE_FILES' ? 'files' : 'images',
      ),
    };
    const referenceService = new R2ObjectReferenceService(
      prisma as any,
      config as unknown as ConfigService,
      storage as unknown as StorageService,
    );

    const matches = await referenceService.checkReferences([
      { logicalBucket: 'PRIVATE_FILES', key: currentKey },
      { logicalBucket: 'PRIVATE_FILES', key: historicalKey },
    ]);

    expect(prisma.productFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          AND: expect.arrayContaining([
            {
              OR: [{ version: { not: null } }, { isActive: true }],
            },
          ]),
        }),
      }),
    );
    expect(matches).toContain(`PRIVATE_FILES\u0000${currentKey}`);
    expect(matches).toContain(`PRIVATE_FILES\u0000${historicalKey}`);
  });

  it('never makes an unknown namespace eligible for deletion', async () => {
    const { service, cleanup } = harness([
      [{ key: 'legacy-unknown/object.png', size: 1, lastModified: old }],
      [],
    ]);

    const summary = await service.run({ deleteMode: true, now });

    expect(summary.skippedUnknownNamespace).toBe(1);
    expect(cleanup.cleanupObject).not.toHaveBeenCalled();
  });

  function harness(bucketPages: Array<Array<{ key: string; size: number; lastModified: Date }>>) {
    return harnessWithStorage(pagesStorage(bucketPages));
  }

  function pagesStorage(
    pages: Array<Array<{ key: string; size: number; lastModified: Date }>>,
  ) {
    const calls = new Map<string, number>();
    return {
      resolveBucket: jest.fn((kind: string) =>
        kind === 'PUBLIC_IMAGES' ? 'images' : 'files',
      ),
      listObjects: jest.fn(async (bucket: string) => {
        const index = calls.get(bucket) ?? 0;
        calls.set(bucket, index + 1);
        const objects = bucket === 'images' ? (pages[index] ?? []) : [];
        return {
          objects,
          continuationToken:
            bucket === 'images' && index < pages.length - 1
              ? `page-${index + 1}`
              : undefined,
        };
      }),
    };
  }

  function harnessWithStorage(storage: ReturnType<typeof pagesStorage>) {
    const cleanup = {
      cleanupObject: jest.fn().mockResolvedValue({ deleted: true, queued: false }),
    };
    const references = {
      checkReferences: jest.fn().mockResolvedValue(new Set()),
      isReferenced: jest.fn().mockResolvedValue(false),
      identity: jest.fn(
        (reference: { logicalBucket: string; key: string }) =>
          `${reference.logicalBucket}\u0000${reference.key}`,
      ),
    };
    const config = {
      get: jest.fn((key: string) =>
        key === 'R2_ORPHAN_CLEANUP_GRACE_HOURS' ? '24' : undefined,
      ),
    };
    const service = new R2OrphanAuditService(
      config as unknown as ConfigService,
      storage as unknown as StorageService,
      cleanup as unknown as StorageCleanupService,
      references as unknown as R2ObjectReferenceService,
    );
    return { service, cleanup, references, storage };
  }
});
