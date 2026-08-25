import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import {
  AdminNotificationDeliveryStatus,
  R2CleanupBucket,
  R2CleanupJobStatus,
  RoleName,
} from '@prisma/client';
import { AdminNotificationService } from '../../src/notifications/admin-notification.service';
import { JwtStrategy } from '../../src/auth/strategies/jwt.strategy';
import { JwtAuthGuard } from '../../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../src/common/guards/roles.guard';
import { PrismaService } from '../../src/prisma/prisma.service';
import { R2CleanupAlertService } from '../../src/storage/r2-cleanup-alert.service';
import { R2CleanupOperationsController } from '../../src/storage/r2-cleanup-operations.controller';
import { R2CleanupOperationsService } from '../../src/storage/r2-cleanup-operations.service';
import { R2CleanupQueueService } from '../../src/storage/r2-cleanup-queue.service';
import { R2CleanupWorker } from '../../src/storage/r2-cleanup.worker';
import { R2ObjectReferenceService } from '../../src/storage/r2-object-reference.service';
import { StorageService } from '../../src/storage/storage.service';

describe('R2 cleanup operations (MySQL integration)', () => {
  const jwtSecret = 'r2-cleanup-operations-secret';
  const prisma = new PrismaService();
  const configValues: Record<string, string> = {
    JWT_ACCESS_SECRET: jwtSecret,
    R2_CLEANUP_MAX_ATTEMPTS: '8',
    R2_CLEANUP_BATCH_SIZE: '20',
    R2_CLEANUP_WORKER_CONCURRENCY: '2',
    R2_CLEANUP_LEASE_TIMEOUT_MS: '30000',
    R2_CLEANUP_BASE_RETRY_DELAY_MS: '1000',
    R2_CLEANUP_MAX_RETRY_DELAY_MS: '8000',
  };
  const config = { get: jest.fn((key: string) => configValues[key]) };
  const storage = {
    deleteObject: jest.fn().mockResolvedValue(undefined),
    logicalBucketFor: jest.fn((bucket: string) =>
      bucket === 'images' ? R2CleanupBucket.PUBLIC_IMAGES : null,
    ),
    resolveBucket: jest.fn(() => 'images'),
  };
  const references = { isReferenced: jest.fn().mockResolvedValue(false) };
  const alerts = {
    handleTerminalFailure: jest.fn().mockResolvedValue('DISABLED'),
  };
  let app: INestApplication;
  let jwt: JwtService;
  let baseUrl: string;
  let adminId: string;
  let buyerId: string;
  let sellerId: string;
  let operations: R2CleanupOperationsService;
  let queue: R2CleanupQueueService;

  beforeAll(async () => {
    await prisma.$connect();
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: jwtSecret }),
      ],
      controllers: [R2CleanupOperationsController],
      providers: [
        R2CleanupOperationsService,
        R2CleanupQueueService,
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: config },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.setGlobalPrefix('api');
    await app.listen(0);
    baseUrl = await app.getUrl();
    jwt = moduleRef.get(JwtService);
    operations = moduleRef.get(R2CleanupOperationsService);
    queue = moduleRef.get(R2CleanupQueueService);
  });

  beforeEach(async () => {
    await reset();
    jest.clearAllMocks();
    storage.deleteObject.mockResolvedValue(undefined);
    references.isReferenced.mockResolvedValue(false);
    alerts.handleTerminalFailure.mockResolvedValue('DISABLED');
    const admin = await createUser(RoleName.admin, 'admin');
    const buyer = await createUser(RoleName.user, 'buyer');
    const seller = await createUser(RoleName.seller, 'seller');
    adminId = admin.id;
    buyerId = buyer.id;
    sellerId = seller.id;
  });

  afterAll(async () => {
    await reset();
    await app.close();
  });

  it('allows only authenticated admins to access monitoring APIs', async () => {
    const path = '/api/admin/system/r2-cleanup/summary';
    expect((await fetch(`${baseUrl}${path}`)).status).toBe(401);
    expect((await api(path, buyerId)).status).toBe(403);
    expect((await api(path, sellerId)).status).toBe(403);
    expect((await api(path, adminId)).status).toBe(200);
  });

  it('returns accurate status and operational summary counts', async () => {
    const now = Date.now();
    await Promise.all([
      createJob(R2CleanupJobStatus.PENDING, {
        attempts: 2,
        createdAt: new Date(now - 3 * 60 * 60 * 1_000),
      }),
      createJob(R2CleanupJobStatus.PROCESSING, {
        lockedAt: new Date(now - 60_000),
      }),
      createJob(R2CleanupJobStatus.SUCCEEDED),
      createJob(R2CleanupJobStatus.SKIPPED_REFERENCED),
      createJob(R2CleanupJobStatus.FAILED, {
        completedAt: new Date(now - 60 * 60 * 1_000),
      }),
      createJob(R2CleanupJobStatus.FAILED, {
        completedAt: new Date(now - 2 * 24 * 60 * 60 * 1_000),
      }),
      createJob(R2CleanupJobStatus.FAILED, {
        completedAt: new Date(now - 10 * 24 * 60 * 60 * 1_000),
      }),
    ]);

    const response = await api('/api/admin/system/r2-cleanup/summary', adminId);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      counts: {
        PENDING: 1,
        PROCESSING: 1,
        SUCCEEDED: 1,
        FAILED: 3,
        SKIPPED_REFERENCED: 1,
      },
      total: 7,
      failedLast24h: 1,
      failedLast7d: 2,
      retryScheduled: 1,
      processingStale: 1,
    });
  });

  it('paginates, filters status/bucket, and sorts jobs server-side', async () => {
    const oldest = await createJob(R2CleanupJobStatus.FAILED, {
      logicalBucket: R2CleanupBucket.PRIVATE_FILES,
      attempts: 1,
      reason: 'source_replaced',
      createdAt: new Date('2026-08-20T00:00:00.000Z'),
      updatedAt: new Date('2026-08-20T00:00:00.000Z'),
    });
    const newest = await createJob(R2CleanupJobStatus.FAILED, {
      logicalBucket: R2CleanupBucket.PRIVATE_FILES,
      attempts: 7,
      reason: 'source_replaced',
      createdAt: new Date('2026-08-21T00:00:00.000Z'),
      updatedAt: new Date('2026-08-21T00:00:00.000Z'),
    });
    await createJob(R2CleanupJobStatus.PENDING, {
      logicalBucket: R2CleanupBucket.PUBLIC_IMAGES,
    });

    const response = await api(
      '/api/admin/system/r2-cleanup/jobs?status=FAILED&bucket=PRIVATE_FILES&reason=source&sortBy=attempts&sortOrder=desc&page=1&limit=1',
      adminId,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      items: [{ id: newest.id, attempts: 7 }],
      total: 2,
      page: 1,
      limit: 1,
      totalPages: 2,
      hasNext: true,
    });

    const secondPage = await api(
      '/api/admin/system/r2-cleanup/jobs?status=FAILED&bucket=PRIVATE_FILES&sortBy=attempts&sortOrder=desc&page=2&limit=1',
      adminId,
    );
    expect((await secondPage.json()).items[0].id).toBe(oldest.id);
  });

  it('returns sanitized job detail without internal dedupe or lease owner', async () => {
    const job = await createJob(R2CleanupJobStatus.FAILED, {
      lastError:
        'token=secret-value provider failed https://r2.example/file?X-Amz-Signature=signed-secret&x=1',
      lockedBy: 'host:pid:worker-secret',
    });
    const response = await api(
      `/api/admin/system/r2-cleanup/jobs/${job.id}`,
      adminId,
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.lastError).toContain('[REDACTED]');
    expect(body.lastError).not.toContain('signed-secret');
    expect(body).not.toHaveProperty('dedupeKey');
    expect(body).not.toHaveProperty('lockedBy');
  });

  it('atomically requeues only FAILED, resets budget, and writes an audit log', async () => {
    const failed = await createJob(R2CleanupJobStatus.FAILED, { attempts: 8 });
    const response = await api(
      `/api/admin/system/r2-cleanup/jobs/${failed.id}/retry`,
      adminId,
      { method: 'POST' },
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      id: failed.id,
      status: R2CleanupJobStatus.PENDING,
      attempts: 0,
      manualRetryCount: 1,
      lastManualRetryBy: adminId,
      completedAt: null,
    });
    expect(
      await prisma.auditLog.findFirst({
        where: {
          actorId: adminId,
          action: 'admin.r2_cleanup.retry',
          entityId: failed.id,
        },
      }),
    ).not.toBeNull();
  });

  it.each([
    R2CleanupJobStatus.PENDING,
    R2CleanupJobStatus.PROCESSING,
    R2CleanupJobStatus.SUCCEEDED,
    R2CleanupJobStatus.SKIPPED_REFERENCED,
  ])('rejects manual retry from %s', async (status) => {
    const job = await createJob(status);
    const response = await api(
      `/api/admin/system/r2-cleanup/jobs/${job.id}/retry`,
      adminId,
      { method: 'POST' },
    );
    expect(response.status).toBe(409);
  });

  it('accepts only one concurrent manual retry and never deletes in the request', async () => {
    const job = await createJob(R2CleanupJobStatus.FAILED);
    const responses = await Promise.all([
      api(`/api/admin/system/r2-cleanup/jobs/${job.id}/retry`, adminId, {
        method: 'POST',
      }),
      api(`/api/admin/system/r2-cleanup/jobs/${job.id}/retry`, adminId, {
        method: 'POST',
      }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(
      await prisma.auditLog.count({
        where: { action: 'admin.r2_cleanup.retry', entityId: job.id },
      }),
    ).toBe(1);
  });

  it('preserves worker reference safety after manual retry', async () => {
    const job = await createJob(R2CleanupJobStatus.FAILED);
    await operations.retryFailed(adminId, job.id);
    references.isReferenced.mockResolvedValue(true);

    await worker().processOnce();

    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(
      (await prisma.r2CleanupJob.findUniqueOrThrow({ where: { id: job.id } }))
        .status,
    ).toBe(R2CleanupJobStatus.SKIPPED_REFERENCED);
  });

  it('lets the worker delete an unreferenced object after manual retry', async () => {
    const job = await createJob(R2CleanupJobStatus.FAILED);
    await operations.retryFailed(adminId, job.id);

    await worker().processOnce();

    expect(storage.deleteObject).toHaveBeenCalledWith('images', job.storageKey);
    expect(
      (await prisma.r2CleanupJob.findUniqueOrThrow({ where: { id: job.id } }))
        .status,
    ).toBe(R2CleanupJobStatus.SUCCEEDED);
  });

  it('bulk retry is selected-ID only, bounded, and transitions FAILED only', async () => {
    const failed = await createJob(R2CleanupJobStatus.FAILED);
    const pending = await createJob(R2CleanupJobStatus.PENDING);
    const response = await api(
      '/api/admin/system/r2-cleanup/jobs/retry-failed',
      adminId,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [failed.id, pending.id] }),
      },
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      requestedCount: 2,
      acceptedCount: 1,
      skippedCount: 1,
      acceptedIds: [failed.id],
    });
    expect(
      await prisma.auditLog.findFirst({
        where: { action: 'admin.r2_cleanup.bulk_retry', actorId: adminId },
      }),
    ).not.toBeNull();

    const tooMany = await api(
      '/api/admin/system/r2-cleanup/jobs/retry-failed',
      adminId,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: Array.from({ length: 101 }, (_, index) => `job-${index}`),
        }),
      },
    );
    expect(tooMany.status).toBe(400);
  });

  it('rejects arbitrary storage key input instead of creating a delete console', async () => {
    const failed = await createJob(R2CleanupJobStatus.FAILED);
    const response = await api(
      '/api/admin/system/r2-cleanup/jobs/retry-failed',
      adminId,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: [failed.id],
          bucket: 'PRIVATE_FILES',
          storageKey: 'products/arbitrary.zip',
        }),
      },
    );
    expect(response.status).toBe(400);
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  function worker() {
    return new R2CleanupWorker(
      prisma,
      config as unknown as ConfigService,
      storage as unknown as StorageService,
      references as unknown as R2ObjectReferenceService,
      queue,
      alerts as unknown as R2CleanupAlertService,
    );
  }

  async function createUser(roleName: RoleName, prefix: string) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName },
    });
    return prisma.user.create({
      data: {
        email: `${prefix}-${Date.now()}-${Math.random()}@r2-operations.test`,
        username: `${prefix}-${Date.now()}-${Math.random()}`,
        emailVerified: true,
        roleId: role.id,
      },
    });
  }

  async function createJob(
    status: R2CleanupJobStatus,
    overrides: Record<string, unknown> = {},
  ) {
    const serial = `${Date.now()}-${Math.random()}`;
    return prisma.r2CleanupJob.create({
      data: {
        logicalBucket: R2CleanupBucket.PUBLIC_IMAGES,
        storageKey: `products/${serial}.png`,
        dedupeKey:
          status === R2CleanupJobStatus.PENDING ||
          status === R2CleanupJobStatus.PROCESSING
            ? `active-${serial}`
            : null,
        entityType: 'product_image',
        entityId: 'product-1',
        reason: 'test_cleanup',
        status,
        attempts: status === R2CleanupJobStatus.FAILED ? 8 : 0,
        completedAt: new Set<R2CleanupJobStatus>([
          R2CleanupJobStatus.FAILED,
          R2CleanupJobStatus.SUCCEEDED,
          R2CleanupJobStatus.SKIPPED_REFERENCED,
        ]).has(status)
          ? new Date()
          : null,
        ...(overrides as object),
      },
    });
  }

  function api(path: string, userId?: string, init: RequestInit = {}) {
    return fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        ...(userId
          ? { Authorization: `Bearer ${jwt.sign({ sub: userId })}` }
          : {}),
      },
    });
  }

  async function reset() {
    await prisma.r2CleanupJob.deleteMany();
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.user.deleteMany();
    await prisma.role.deleteMany();
  }
});

describe('R2 cleanup terminal failure alerting (MySQL integration)', () => {
  const prisma = new PrismaService();
  const configValues: Record<string, string> = {
    R2_CLEANUP_ALERT_ENABLED: 'true',
    R2_CLEANUP_ALERT_THRESHOLD: '3',
    R2_CLEANUP_ALERT_WINDOW_MINUTES: '30',
    R2_CLEANUP_ALERT_COOLDOWN_MINUTES: '60',
  };
  const config = { get: jest.fn((key: string) => configValues[key]) };
  const notifications = { notify: jest.fn() };
  let alerts: R2CleanupAlertService;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.r2CleanupJob.deleteMany();
    jest.clearAllMocks();
    notifications.notify.mockImplementation(async (input) => {
      const delivery = await prisma.adminNotificationDelivery.create({
        data: {
          eventType: input.eventType,
          entityId: input.entityId,
          idempotencyKey: input.idempotencyKey,
          subject: input.subject,
          title: input.title,
          message: input.message,
          status: AdminNotificationDeliveryStatus.PENDING,
        },
      });
      return { status: 'QUEUED', deliveryId: delivery.id };
    });
    alerts = new R2CleanupAlertService(
      prisma,
      config as unknown as ConfigService,
      notifications as unknown as AdminNotificationService,
    );
  });

  afterAll(async () => {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.r2CleanupJob.deleteMany();
    await prisma.$disconnect();
  });

  it('does not alert below the configured threshold', async () => {
    const job = await failedJob();
    await failedJob();
    expect(await alerts.handleTerminalFailure(job.id)).toBe('BELOW_THRESHOLD');
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('queues one durable Admin alert at threshold and cooldown prevents spam', async () => {
    const first = await failedJob();
    await failedJob();
    const latest = await failedJob();

    expect(await alerts.handleTerminalFailure(latest.id)).toBe('QUEUED');
    expect(await alerts.handleTerminalFailure(first.id)).toBe('COOLDOWN');
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(
      await prisma.adminNotificationDelivery.count({
        where: { eventType: 'R2_CLEANUP_FAILURE_ALERT' },
      }),
    ).toBe(1);
  });

  it('contains notification queue failures without breaking cleanup state', async () => {
    const first = await failedJob();
    await failedJob();
    await failedJob();
    notifications.notify.mockRejectedValue(new Error('notification DB down'));

    await expect(alerts.handleTerminalFailure(first.id)).resolves.toBe(
      'FAILED',
    );
    expect(
      await prisma.r2CleanupJob.count({
        where: { status: R2CleanupJobStatus.FAILED },
      }),
    ).toBe(3);
  });

  async function failedJob() {
    const serial = `${Date.now()}-${Math.random()}`;
    return prisma.r2CleanupJob.create({
      data: {
        logicalBucket: R2CleanupBucket.PUBLIC_IMAGES,
        storageKey: `products/alert-${serial}.png`,
        entityType: 'product_image',
        reason: 'alert_test',
        status: R2CleanupJobStatus.FAILED,
        attempts: 8,
        completedAt: new Date(),
      },
    });
  }
});
