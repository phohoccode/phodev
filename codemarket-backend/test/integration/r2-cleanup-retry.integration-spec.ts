import { ConfigService } from '@nestjs/config';
import { R2CleanupJobStatus } from '@prisma/client';
import { PrismaService } from '../../src/prisma/prisma.service';
import { R2CleanupQueueService } from '../../src/storage/r2-cleanup-queue.service';
import { R2CleanupWorker } from '../../src/storage/r2-cleanup.worker';
import { R2ObjectReferenceService } from '../../src/storage/r2-object-reference.service';
import { StorageCleanupService } from '../../src/storage/storage-cleanup.service';
import { StorageService } from '../../src/storage/storage.service';

describe('Persistent R2 cleanup retry queue (MySQL integration)', () => {
  const prisma = new PrismaService();
  const storage = {
    deleteObject: jest.fn().mockResolvedValue(undefined),
    logicalBucketFor: jest.fn((bucket: string) =>
      bucket === 'images'
        ? 'PUBLIC_IMAGES'
        : bucket === 'files'
          ? 'PRIVATE_FILES'
          : null,
    ),
    resolveBucket: jest.fn((kind: string) =>
      kind === 'PUBLIC_IMAGES' ? 'images' : 'files',
    ),
  };
  const references = { isReferenced: jest.fn().mockResolvedValue(false) };
  const alerts = {
    handleTerminalFailure: jest.fn().mockResolvedValue('DISABLED'),
  };
  const config = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        R2_CLEANUP_MAX_ATTEMPTS: '8',
        R2_CLEANUP_BATCH_SIZE: '20',
        R2_CLEANUP_WORKER_CONCURRENCY: '2',
        R2_CLEANUP_LEASE_TIMEOUT_MS: '30000',
        R2_CLEANUP_BASE_RETRY_DELAY_MS: '1000',
        R2_CLEANUP_MAX_RETRY_DELAY_MS: '8000',
      };
      return values[key];
    }),
  };
  let queue: R2CleanupQueueService;
  let cleanup: StorageCleanupService;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await prisma.r2CleanupJob.deleteMany();
    jest.clearAllMocks();
    storage.deleteObject.mockResolvedValue(undefined);
    references.isReferenced.mockResolvedValue(false);
    alerts.handleTerminalFailure.mockResolvedValue('DISABLED');
    queue = new R2CleanupQueueService(
      prisma,
      config as unknown as ConfigService,
      storage as unknown as StorageService,
    );
    cleanup = new StorageCleanupService(
      storage as unknown as StorageService,
      queue,
    );
  });

  afterAll(async () => {
    await prisma.r2CleanupJob.deleteMany();
    await prisma.$disconnect();
  });

  it('deletes immediately without creating an unnecessary retry job', async () => {
    await expect(cleanup.safeDeleteObject(request('immediate.png'))).resolves.toBe(true);
    expect(await prisma.r2CleanupJob.count()).toBe(0);
  });

  it('persists one active job when immediate or concurrent cleanup fails', async () => {
    storage.deleteObject.mockRejectedValue(new Error('R2 timeout'));
    await Promise.all([
      cleanup.safeDeleteObject(request('retry.png')),
      cleanup.safeDeleteObject(request('retry.png')),
      cleanup.safeDeleteObject(request('retry.png')),
    ]);

    expect(await prisma.r2CleanupJob.count()).toBe(1);
    expect(await prisma.r2CleanupJob.findFirst()).toMatchObject({
      logicalBucket: 'PUBLIC_IMAGES',
      storageKey: 'products/retry.png',
      status: R2CleanupJobStatus.PENDING,
      attempts: 0,
    });
  });

  it('treats an already missing object as immediate idempotent success', async () => {
    storage.deleteObject.mockRejectedValue({
      name: 'NoSuchKey',
      $metadata: { httpStatusCode: 404 },
    });

    await expect(cleanup.safeDeleteObject(request('already-gone.png'))).resolves.toBe(true);
    expect(await prisma.r2CleanupJob.count()).toBe(0);
  });

  it('does not replace the caller error when durable enqueue also fails', async () => {
    const businessError = new Error('authoritative DB write failed');
    storage.deleteObject.mockRejectedValue(new Error('R2 unavailable'));
    jest.spyOn(queue, 'enqueue').mockRejectedValue(new Error('MySQL unavailable'));

    const compensateAndRethrow = async () => {
      await cleanup.safeDeleteObject(request('compensation.png'));
      throw businessError;
    };

    await expect(compensateAndRethrow()).rejects.toBe(businessError);
  });

  it('allows only one of two worker instances to claim a job', async () => {
    await queue.enqueue(request('concurrent.png'));
    const [first, second] = [worker(), worker()];

    const claimed = await Promise.all([first.processOnce(), second.processOnce()]);

    expect(claimed.reduce((sum, count) => sum + count, 0)).toBe(1);
    expect(storage.deleteObject).toHaveBeenCalledTimes(1);
    expect(await statusOf('concurrent.png')).toBe(R2CleanupJobStatus.SUCCEEDED);
  });

  it('recovers a stale PROCESSING lease', async () => {
    const job = await queue.enqueue(request('stale.png'));
    await prisma.r2CleanupJob.update({
      where: { id: job.id },
      data: {
        status: R2CleanupJobStatus.PROCESSING,
        lockedAt: new Date(Date.now() - 60_000),
        lockedBy: 'dead-worker',
      },
    });

    await worker().processOnce();

    expect(await statusOf('stale.png')).toBe(R2CleanupJobStatus.SUCCEEDED);
  });

  it('schedules exponential retry and succeeds on a later attempt', async () => {
    const job = await queue.enqueue(request('backoff.png'));
    storage.deleteObject.mockRejectedValueOnce(new Error('temporary 5xx'));
    const before = Date.now();
    const cleanupWorker = worker();

    await cleanupWorker.processOnce();
    const pending = await prisma.r2CleanupJob.findUniqueOrThrow({ where: { id: job.id } });
    expect(pending.status).toBe(R2CleanupJobStatus.PENDING);
    expect(pending.attempts).toBe(1);
    expect(pending.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(before + 900);

    await prisma.r2CleanupJob.update({
      where: { id: job.id },
      data: { nextAttemptAt: new Date(0) },
    });
    await cleanupWorker.processOnce();
    expect(await statusOf('backoff.png')).toBe(R2CleanupJobStatus.SUCCEEDED);
  });

  it('moves a job to terminal FAILED after max attempts', async () => {
    const job = await prisma.r2CleanupJob.create({
      data: {
        logicalBucket: 'PUBLIC_IMAGES',
        storageKey: 'products/exhausted.png',
        dedupeKey: 'exhausted',
        entityType: 'test',
        reason: 'test',
        maxAttempts: 1,
      },
    });
    storage.deleteObject.mockRejectedValue(new Error('temporary outage'));

    await worker().processOnce();

    expect(await prisma.r2CleanupJob.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({
      status: R2CleanupJobStatus.FAILED,
      attempts: 1,
      dedupeKey: null,
    });
  });

  it('treats a missing R2 object as idempotent success', async () => {
    await queue.enqueue(request('missing.png'));
    storage.deleteObject.mockRejectedValue({
      name: 'NoSuchKey',
      $metadata: { httpStatusCode: 404 },
    });

    await worker().processOnce();

    expect(await statusOf('missing.png')).toBe(R2CleanupJobStatus.SUCCEEDED);
  });

  it('re-checks current DB references and skips deletion when referenced again', async () => {
    await queue.enqueue(request('referenced-again.png'));
    references.isReferenced.mockResolvedValue(true);

    await worker().processOnce();

    expect(await statusOf('referenced-again.png')).toBe(
      R2CleanupJobStatus.SKIPPED_REFERENCED,
    );
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  function worker() {
    return new R2CleanupWorker(
      prisma,
      config as unknown as ConfigService,
      storage as unknown as StorageService,
      references as unknown as R2ObjectReferenceService,
      queue,
      alerts as any,
    );
  }

  function request(name: string) {
    return {
      bucket: 'images',
      key: `products/${name}`,
      entityType: 'product_image',
      entityId: 'product-1',
      reason: 'test_cleanup',
    };
  }

  async function statusOf(name: string) {
    return (
      await prisma.r2CleanupJob.findFirstOrThrow({
        where: { storageKey: `products/${name}` },
        select: { status: true },
      })
    ).status;
  }
});
