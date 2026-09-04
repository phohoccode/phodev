import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  RefundStatus,
  RefundWalletStatus,
  RoleName,
  SellerStatus,
} from '@prisma/client';
import { Readable } from 'stream';
import { ChatService } from '../../src/chat/chat.service';
import { DownloadsService } from '../../src/downloads/downloads.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { SellerService } from '../../src/seller/seller.service';
import { R2OrphanAuditService } from '../../src/storage/r2-orphan-audit.service';
import { R2ObjectReferenceService } from '../../src/storage/r2-object-reference.service';
import { StorageCleanupService } from '../../src/storage/storage-cleanup.service';
import type { StorageObject } from '../../src/storage/storage.interface';
import { StorageService } from '../../src/storage/storage.service';

describe('Safe R2 cleanup lifecycle (MySQL integration)', () => {
  const prisma = new PrismaService();
  const cleanup = {
    safeDeleteObject: jest.fn().mockResolvedValue(true),
  };
  const storage = {
    uploadPrivateFile: jest.fn(),
    uploadPublicImage: jest.fn(),
    deleteObject: jest.fn().mockResolvedValue(undefined),
    streamPrivateFile: jest.fn().mockResolvedValue({
      stream: Readable.from(Buffer.from('source')),
      contentLength: 6,
      contentType: 'application/zip',
    }),
  };
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'MAX_IMAGE_SIZE_MB') return '2';
      if (key === 'MAX_SOURCE_FILE_SIZE_MB') return '50';
      if (key === 'MAX_PRODUCT_IMAGES') return '11';
      return undefined;
    }),
  };
  const coupons = {};
  let sellerService: SellerService;
  let sellerUserId: string;
  let sellerId: string;
  let buyerId: string;
  let productId: string;
  let sequence = 0;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
    jest.clearAllMocks();
    cleanup.safeDeleteObject.mockResolvedValue(true);
    storage.deleteObject.mockResolvedValue(undefined);
    storage.streamPrivateFile.mockResolvedValue({
      stream: Readable.from(Buffer.from('source')),
      contentLength: 6,
      contentType: 'application/zip',
    });
    sellerService = new SellerService(
      prisma,
      config as unknown as ConfigService,
      storage as unknown as StorageService,
      coupons as any,
      cleanup as unknown as StorageCleanupService,
    );
    await seedProduct();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('publishes an immutable version and retains the prior object', async () => {
    const oldFile = await createSource('old/source-a.zip', true, '1.0.0');
    storage.uploadPrivateFile.mockResolvedValueOnce(
      storedFile('new/source-b.zip'),
    );

    const created = await sellerService.createProductVersion(
      sellerUserId,
      RoleName.seller,
      productId,
      { version: '1.1.0', changelog: 'New release' },
      sourceUpload('source-b.zip'),
    );

    expect(created).toMatchObject({
      originalName: 'source-b.zip',
      fileExt: '.zip',
      version: '1.1.0',
      changelog: 'New release',
      isActive: true,
      isCurrent: true,
    });
    expect(created).not.toHaveProperty('storageKey');
    expect(
      await prisma.productFile.count({
        where: { productId, isActive: true, deletedAt: null },
      }),
    ).toBe(1);
    expect(
      await prisma.productFile.findUniqueOrThrow({
        where: { id: oldFile.id },
        select: { isActive: true },
      }),
    ).toEqual({ isActive: false });
    expect(cleanup.safeDeleteObject).not.toHaveBeenCalled();
    await expect(
      prisma.productFile.findUniqueOrThrow({ where: { id: oldFile.id } }),
    ).resolves.toMatchObject({ storageKey: 'old/source-a.zip', version: '1.0.0' });
    await expect(
      prisma.product.findUniqueOrThrow({ where: { id: productId } }),
    ).resolves.toMatchObject({
      currentProductFileId: created.id,
      status: ProductStatus.pending,
    });
  });

  it('returns only public active-source metadata to the owning seller', async () => {
    await createSource('private/products/current-source.zip', true, '1.0.0');

    const source = await sellerService.getActiveSource(
      sellerUserId,
      RoleName.seller,
      productId,
    );

    expect(source).toMatchObject({
      originalName: 'current-source.zip',
      fileExt: '.zip',
      mimeType: 'application/zip',
      size: 1024,
      version: '1.0.0',
      isActive: true,
      isCurrent: true,
    });
    expect(source).not.toHaveProperty('storageKey');
    expect(source).not.toHaveProperty('bucket');
    expect(source).not.toHaveProperty('path');
  });

  it('streams the active source for its owner and denies another seller', async () => {
    const source = await createSource(
      'private/products/owner-source.zip',
      true,
      '1.0.0',
    );
    const sellerRole = await prisma.role.findUniqueOrThrow({
      where: { name: RoleName.seller },
    });
    const otherUser = await prisma.user.create({
      data: {
        email: `other-seller-${sequence}@r2-cleanup.test`,
        roleId: sellerRole.id,
        emailVerified: true,
      },
    });
    await prisma.sellerProfile.create({
      data: {
        userId: otherUser.id,
        shopName: `Other R2 Shop ${sequence}`,
        slug: `other-r2-shop-${sequence}`,
        status: SellerStatus.approved,
      },
    });

    await expect(
      sellerService.prepareSourceDownload(
        sellerUserId,
        RoleName.seller,
        productId,
      ),
    ).resolves.toMatchObject({
      fileName: 'owner-source.zip',
      mimeType: 'application/zip',
      size: 6,
    });
    expect(storage.streamPrivateFile).toHaveBeenCalledWith(
      'private/products/owner-source.zip',
    );

    await expect(
      sellerService.getActiveSource(
        otherUser.id,
        RoleName.seller,
        productId,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      sellerService.prepareSourceDownload(
        otherUser.id,
        RoleName.seller,
        productId,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      sellerService.prepareVersionDownload(
        otherUser.id,
        RoleName.seller,
        productId,
        source.id,
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects source replacement through the legacy update path', async () => {
    await createSource('old/update-source-a.zip', true, '1.0.0');
    await expect(
      sellerService.updateProduct(
        sellerUserId,
        RoleName.seller,
        productId,
        {},
        { sourceFile: sourceUpload('update-source-b.zip') },
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled();
  });

  it('preserves the active source when the new R2 upload fails', async () => {
    const oldFile = await createSource('old/source-a.zip', true, '1.0.0');
    storage.uploadPrivateFile.mockRejectedValueOnce(
      new Error('R2 upload failed'),
    );

    await expect(
      sellerService.createProductVersion(
        sellerUserId,
        RoleName.seller,
        productId,
        { version: '1.1.0', changelog: 'Failed upload' },
        sourceUpload('source-b.zip'),
      ),
    ).rejects.toThrow('R2 upload failed');

    expect(
      await prisma.productFile.findUniqueOrThrow({
        where: { id: oldFile.id },
        select: { isActive: true },
      }),
    ).toEqual({ isActive: true });
    expect(
      await prisma.productFile.count({
        where: { productId, isActive: true, deletedAt: null },
      }),
    ).toBe(1);
    expect(cleanup.safeDeleteObject).not.toHaveBeenCalled();
  });

  it('cleans the new object and preserves the active source when DB persistence fails', async () => {
    const oldFile = await createSource('old/source-a.zip', true, '1.0.0');
    storage.uploadPrivateFile.mockResolvedValueOnce(
      storedFile('new/source-b.zip'),
    );
    jest
      .spyOn(prisma as any, '$transaction')
      .mockRejectedValueOnce(new Error('DB transaction failed'));

    await expect(
      sellerService.createProductVersion(
        sellerUserId,
        RoleName.seller,
        productId,
        { version: '1.1.0', changelog: 'Failed persistence' },
        sourceUpload('source-b.zip'),
      ),
    ).rejects.toBeTruthy();

    expect(
      await prisma.productFile.findUniqueOrThrow({
        where: { id: oldFile.id },
        select: { isActive: true },
      }),
    ).toEqual({ isActive: true });
    expect(cleanup.safeDeleteObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'new/source-b.zip',
        reason: 'db_persistence_failed',
      }),
    );
    expect(cleanup.safeDeleteObject).not.toHaveBeenCalledWith(
      expect.objectContaining({ key: 'old/source-a.zip' }),
    );
  });

  it('rejects a duplicate version and compensates its uploaded object', async () => {
    await createSource('old/source-a.zip', true, '1.0.0');
    storage.uploadPrivateFile.mockResolvedValueOnce(
      storedFile('new/source-b.zip'),
    );

    await expect(
      sellerService.createProductVersion(
        sellerUserId,
        RoleName.seller,
        productId,
        { version: '1.0.0', changelog: 'Duplicate' },
        sourceUpload('source-b.zip'),
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(cleanup.safeDeleteObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'new/source-b.zip',
        reason: 'db_persistence_failed',
      }),
    );
  });

  it('serializes concurrent version publishes with exactly one current release', async () => {
    await createSource('old/source-a.zip', true, '1.0.0');
    let uploadNumber = 0;
    storage.uploadPrivateFile.mockImplementation(async () => {
      uploadNumber += 1;
      return storedFile(`new/source-${uploadNumber}.zip`);
    });

    const results = await Promise.allSettled([
      sellerService.createProductVersion(
        sellerUserId,
        RoleName.seller,
        productId,
        { version: '1.1.0', changelog: 'Concurrent one' },
        sourceUpload('source-1.zip'),
      ),
      sellerService.createProductVersion(
        sellerUserId,
        RoleName.seller,
        productId,
        { version: '1.1.0', changelog: 'Concurrent two' },
        sourceUpload('source-2.zip'),
      ),
    ]);

    const active = await prisma.productFile.findMany({
      where: { productId, isActive: true, deletedAt: null },
      select: { storageKey: true, version: true },
    });
    const deletedKeys = cleanup.safeDeleteObject.mock.calls.map(
      ([request]) => request.key,
    );
    expect(active).toHaveLength(1);
    expect(active[0].version).toBe('1.1.0');
    expect(deletedKeys).not.toContain(active[0].storageKey);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });

  it('cleans every successful image upload when a later upload fails', async () => {
    storage.uploadPublicImage
      .mockResolvedValueOnce(storedImage('images/first.png'))
      .mockRejectedValueOnce(new Error('R2 upload failed'));

    await expect(
      sellerService.uploadImages(sellerUserId, RoleName.seller, productId, [
        imageUpload('first.png'),
        imageUpload('second.png'),
      ]),
    ).rejects.toThrow('R2 upload failed');

    expect(cleanup.safeDeleteObject).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'images/first.png' }),
    );
    expect(await prisma.productImage.count({ where: { productId } })).toBe(0);
  });

  it('swaps avatars DB-first and compensates the new upload on DB failure', async () => {
    await prisma.sellerProfile.update({
      where: { id: sellerId },
      data: {
        avatarUrl: 'https://images.example/avatars/a.png',
        avatarBucket: 'images',
        avatarStorageKey: 'avatars/a.png',
      },
    });
    storage.uploadPublicImage.mockResolvedValueOnce(
      storedImage('avatars/b.png'),
    );

    await sellerService.uploadProfileAvatar(
      sellerUserId,
      RoleName.seller,
      imageUpload('b.png'),
    );
    expect(cleanup.safeDeleteObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'avatars/a.png',
        reason: 'avatar_replaced',
      }),
    );

    cleanup.safeDeleteObject.mockClear();
    storage.uploadPublicImage.mockResolvedValueOnce(
      storedImage('avatars/c.png'),
    );
    jest
      .spyOn(prisma.sellerProfile, 'update')
      .mockRejectedValueOnce(new Error('DB unavailable'));

    await expect(
      sellerService.uploadProfileAvatar(
        sellerUserId,
        RoleName.seller,
        imageUpload('c.png'),
      ),
    ).rejects.toThrow('DB unavailable');
    expect(cleanup.safeDeleteObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'avatars/c.png',
        reason: 'avatar_db_persistence_failed',
      }),
    );
  });

  it('keeps the purchased snapshot and grants future downloads only after approval', async () => {
    const purchased = await createSource(
      'products/version-1.0.0.zip',
      true,
      '1.0.0',
    );
    const order = await prisma.order.create({
      data: {
        userId: buyerId,
        orderNumber: `VERSION-${Date.now()}`,
        status: OrderStatus.paid,
        subtotal: 100_000,
        total: 100_000,
        paidAt: new Date(),
      },
    });
    const item = await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId,
        productFileId: purchased.id,
        sellerId,
        productTitle: 'R2 Product',
        productSlug: `r2-product-${sequence}`,
        unitPrice: 100_000,
        totalPrice: 100_000,
      },
    });
    storage.uploadPrivateFile.mockResolvedValueOnce(
      storedFile('products/version-1.1.0.zip'),
    );

    const current = await sellerService.createProductVersion(
      sellerUserId,
      RoleName.seller,
      productId,
      { version: '1.1.0', changelog: 'Future update' },
      sourceUpload('version-1.1.0.zip'),
    );
    const downloads = new DownloadsService(
      prisma,
      storage as unknown as StorageService,
    );
    const [pendingEntry] = await downloads.findPurchasedProducts(buyerId);

    expect(pendingEntry).toMatchObject({
      purchasedVersion: { id: purchased.id, version: '1.0.0' },
      currentVersion: { id: purchased.id, version: '1.0.0' },
    });
    expect(pendingEntry.files).toHaveLength(1);
    await expect(
      downloads.prepareDownload(buyerId, current.id, {}),
    ).rejects.toMatchObject({ status: 404 });

    const approvedAt = new Date();
    await prisma.$transaction([
      prisma.productFile.update({
        where: { id: current.id },
        data: { publishedAt: approvedAt },
      }),
      prisma.product.update({
        where: { id: productId },
        data: { status: ProductStatus.approved },
      }),
    ]);
    const [entry] = await downloads.findPurchasedProducts(buyerId);

    expect(entry).toMatchObject({
      orderItemId: item.id,
      purchasedVersion: { id: purchased.id, version: '1.0.0' },
      currentVersion: { id: current.id, version: '1.1.0' },
    });
    expect(entry.files).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: purchased.id, isPurchased: true }),
        expect.objectContaining({ id: current.id, isCurrent: true }),
      ]),
    );
    await expect(
      downloads.prepareDownload(buyerId, purchased.id, {}),
    ).resolves.toMatchObject({ fileName: purchased.originalName });
    await expect(
      downloads.prepareDownload(buyerId, current.id, {}),
    ).resolves.toMatchObject({ fileName: current.originalName });

    const buyerRole = await prisma.role.findUniqueOrThrow({
      where: { name: RoleName.user },
    });
    const stranger = await prisma.user.create({
      data: {
        email: `stranger-${sequence}@r2-cleanup.test`,
        roleId: buyerRole.id,
        emailVerified: true,
      },
    });
    await expect(
      downloads.prepareDownload(stranger.id, current.id, {}),
    ).rejects.toMatchObject({ status: 403 });

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        userId: buyerId,
        amount: 100_000,
        status: PaymentStatus.success,
        paidAt: new Date(),
      },
    });
    await prisma.refund.create({
      data: {
        idempotencyKey: `version-refund-${item.id}`,
        orderId: order.id,
        orderItemId: item.id,
        paymentId: payment.id,
        buyerId,
        sellerId,
        amount: 100_000,
        reason: 'Version entitlement test',
        status: RefundStatus.COMPLETED,
        walletStatus: RefundWalletStatus.REVERSED,
        completedAt: new Date(),
      },
    });
    await expect(
      downloads.prepareDownload(buyerId, purchased.id, {}),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      downloads.prepareDownload(buyerId, current.id, {}),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('preserves the active source and historical download after product soft-delete', async () => {
    const source = await createSource('active/purchased.zip', true, '1.0.0');
    const order = await prisma.order.create({
      data: {
        userId: buyerId,
        orderNumber: `R2-${Date.now()}`,
        status: OrderStatus.paid,
        subtotal: 100_000,
        total: 100_000,
        paidAt: new Date(),
      },
    });
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId,
        productFileId: source.id,
        sellerId,
        productTitle: 'R2 Product',
        productSlug: `r2-product-${sequence}`,
        unitPrice: 100_000,
        totalPrice: 100_000,
      },
    });

    await sellerService.softDeleteProduct(
      sellerUserId,
      RoleName.seller,
      productId,
    );
    const downloads = new DownloadsService(
      prisma,
      storage as unknown as StorageService,
    );
    await downloads.prepareDownload(buyerId, source.id, {});

    expect(storage.streamPrivateFile).toHaveBeenCalledWith(
      'active/purchased.zip',
    );
    expect(cleanup.safeDeleteObject).not.toHaveBeenCalledWith(
      expect.objectContaining({ key: 'active/purchased.zip' }),
    );
  });

  it('protects every retained version but not inactive legacy metadata', async () => {
    await createSource('products/active-source.zip', true, '1.0.0');
    await createSource('products/historical-source.zip', false, '0.9.0');
    await createSource('products/inactive-legacy-source.zip', false, null);
    const referenceStorage = {
      resolveBucket: jest.fn((kind: string) =>
        kind === 'PRIVATE_FILES' ? 'files' : 'images',
      ),
    };
    const referenceService = new R2ObjectReferenceService(
      prisma,
      config as unknown as ConfigService,
      referenceStorage as unknown as StorageService,
    );

    const references = await referenceService.checkReferences([
      { logicalBucket: 'PRIVATE_FILES', key: 'products/active-source.zip' },
      { logicalBucket: 'PRIVATE_FILES', key: 'products/historical-source.zip' },
      { logicalBucket: 'PRIVATE_FILES', key: 'products/inactive-legacy-source.zip' },
    ]);

    expect(references).toContain(
      'PRIVATE_FILES\u0000products/active-source.zip',
    );
    expect(references).toContain(
      'PRIVATE_FILES\u0000products/historical-source.zip',
    );
    expect(references).not.toContain(
      'PRIVATE_FILES\u0000products/inactive-legacy-source.zip',
    );
  });

  async function seedProduct() {
    sequence += 1;
    const sellerRole = await prisma.role.create({
      data: { name: RoleName.seller },
    });
    const buyerRole = await prisma.role.create({
      data: { name: RoleName.user },
    });
    const sellerUser = await prisma.user.create({
      data: {
        email: `seller-${sequence}@r2-cleanup.test`,
        roleId: sellerRole.id,
        emailVerified: true,
      },
    });
    const buyer = await prisma.user.create({
      data: {
        email: `buyer-${sequence}@r2-cleanup.test`,
        roleId: buyerRole.id,
        emailVerified: true,
      },
    });
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        shopName: `R2 Shop ${sequence}`,
        slug: `r2-shop-${sequence}`,
        status: SellerStatus.approved,
      },
    });
    const category = await prisma.category.create({
      data: { name: `R2 Category ${sequence}`, slug: `r2-category-${sequence}` },
    });
    const product = await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: category.id,
        title: 'R2 Product',
        slug: `r2-product-${sequence}`,
        description: 'Cleanup lifecycle test',
        price: 100_000,
        status: ProductStatus.approved,
      },
    });
    sellerUserId = sellerUser.id;
    sellerId = seller.id;
    buyerId = buyer.id;
    productId = product.id;
  }

  async function createSource(
    key: string,
    isActive: boolean,
    version: string | null = isActive ? '1.0.0' : null,
  ) {
    const source = await prisma.productFile.create({
      data: {
        productId,
        originalName: key.split('/').pop() ?? key,
        fileName: key.split('/').pop() ?? key,
        fileExt: '.zip',
        mimeType: 'application/zip',
        size: 1024,
        path: key,
        storageDriver: 'r2',
        bucket: 'files',
        storageKey: key,
        version,
        changelog: version ? `Release ${version}` : null,
        isActive,
        publishedAt: version ? new Date() : null,
      },
    });
    if (isActive) {
      await prisma.product.update({
        where: { id: productId },
        data: { currentProductFileId: source.id },
      });
    }
    return source;
  }

  function sourceUpload(name: string, size = 1024) {
    return {
      originalname: name,
      mimetype: 'application/zip',
      size,
      buffer: Buffer.from('source'),
    };
  }

  function imageUpload(name: string) {
    return {
      originalname: name,
      mimetype: 'image/png',
      size: 1024,
      buffer: Buffer.from('image'),
    };
  }

  function storedFile(key: string): StorageObject {
    return {
      driver: 'r2',
      bucket: 'files',
      key,
      originalName: key.split('/').pop() ?? key,
      mimeType: 'application/zip',
      size: 1024,
      ext: '.zip',
    };
  }

  function storedImage(key: string): StorageObject {
    return {
      driver: 'r2',
      bucket: 'images',
      key,
      url: `https://images.example/${key}`,
      originalName: key.split('/').pop() ?? key,
      mimeType: 'image/png',
      size: 1024,
      ext: '.png',
    };
  }

  async function resetDatabase() {
    await prisma.adminNotificationDelivery.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.announcement.deleteMany();
    await prisma.conversationReport.deleteMany();
    await prisma.message.deleteMany();
    await prisma.quickReply.deleteMany();
    await prisma.conversation.deleteMany();
    await prisma.disputeComment.deleteMany();
    await prisma.dispute.deleteMany();
    await prisma.sellerTransaction.deleteMany();
    await prisma.payoutRequest.deleteMany();
    await prisma.sellerPayoutMethod.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.couponRedemption.deleteMany();
    await prisma.couponUserUsage.deleteMany();
    await prisma.download.deleteMany();
    await prisma.review.deleteMany();
    await prisma.productReport.deleteMany();
    await prisma.productReportIncident.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.order.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.productFile.deleteMany();
    await prisma.productImage.deleteMany();
    await prisma.sellerWallet.deleteMany();
    await prisma.product.deleteMany();
    await prisma.sellerProfile.deleteMany();
    await prisma.category.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.emailVerificationToken.deleteMany();
    await prisma.user.deleteMany();
    await prisma.role.deleteMany();
  }
});

describe('Chat recall storage retention', () => {
  function harness(reportCount: number) {
    const conversation = {
      id: 'conversation-1',
      buyerId: 'buyer-1',
      seller: { userId: 'seller-user-1' },
    };
    const message = {
      id: 'message-1',
      conversationId: conversation.id,
      senderId: 'buyer-1',
      type: 'IMAGE',
      content: null,
      imageUrl: 'https://images.example/chat/image.png',
      imageBucket: 'images',
      imageKey: 'chat/image.png',
      imageMimeType: 'image/png',
      imageSize: 100,
      imageMeta: [
        {
          url: 'https://images.example/chat/image.png',
          bucket: 'images',
          key: 'chat/image.png',
          mimeType: 'image/png',
          size: 100,
        },
      ],
      isRevoked: false,
      isRead: false,
      isPinned: false,
      createdAt: new Date(),
      sender: {},
      conversation,
    };
    const tx = {
      message: {
        update: jest.fn().mockResolvedValue({ ...message, isRevoked: true }),
        findFirst: jest.fn().mockResolvedValue({ id: message.id }),
      },
      conversation: { update: jest.fn().mockResolvedValue({}) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
      conversationReport: { count: jest.fn().mockResolvedValue(reportCount) },
    };
    const prisma = {
      message: { findUnique: jest.fn().mockResolvedValue(message) },
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
    const cleanup = { safeDeleteObject: jest.fn().mockResolvedValue(true) };
    const service = new ChatService(
      prisma as any,
      {} as StorageService,
      {} as any,
      {} as any,
      cleanup as unknown as StorageCleanupService,
    );
    jest
      .spyOn(service as any, 'getAuthorizedConversation')
      .mockResolvedValue(conversation);
    return { service, cleanup };
  }

  it('cleans a recalled image when no moderation report exists', async () => {
    const { service, cleanup } = harness(0);
    await service.revokeMessage('buyer-1', 'message-1');
    expect(cleanup.safeDeleteObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'chat/image.png',
        reason: 'chat_message_recalled',
      }),
    );
  });

  it('retains recalled image evidence when the conversation has a report', async () => {
    const { service, cleanup } = harness(1);
    await service.revokeMessage('buyer-1', 'message-1');
    expect(cleanup.safeDeleteObject).not.toHaveBeenCalled();
  });
});

describe('R2 orphan audit safeguards', () => {
  function harness() {
    const old = new Date('2026-08-20T00:00:00.000Z');
    const recent = new Date('2026-08-23T23:30:00.000Z');
    const prisma = {
      productImage: {
        findMany: jest.fn().mockResolvedValue([
          {
            bucket: 'images',
            storageKey: 'products/referenced-image.png',
            storageDriver: 'r2',
            path: 'products/referenced-image.png',
            url: 'https://images.example/products/referenced-image.png',
          },
        ]),
      },
      productFile: {
        findMany: jest.fn().mockResolvedValue([
          {
            bucket: 'files',
            storageKey: 'products/referenced-source.zip',
            storageDriver: 'r2',
            path: 'products/referenced-source.zip',
          },
        ]),
      },
      sellerProfile: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      category: { findMany: jest.fn().mockResolvedValue([]) },
      product: { findMany: jest.fn().mockResolvedValue([]) },
      message: { findMany: jest.fn().mockResolvedValue([]) },
      conversationReport: { findMany: jest.fn().mockResolvedValue([]) },
      disputeComment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const storage = {
      listObjects: jest.fn(async (bucket: string) => ({
        objects:
          bucket === 'images'
            ? [
                { key: 'products/referenced-image.png', size: 100, lastModified: old },
                { key: 'products/orphan.png', size: 200, lastModified: old },
                { key: 'products/recent.png', size: 300, lastModified: recent },
              ]
            : [
                { key: 'products/referenced-source.zip', size: 400, lastModified: old },
              ],
      })),
    };
    const cleanup = {
      cleanupObject: jest.fn().mockResolvedValue({ deleted: true, queued: false }),
    };
    const config = {
      get: jest.fn((key: string) => {
        if (key === 'R2_IMAGES_BUCKET') return 'images';
        if (key === 'R2_FILES_BUCKET') return 'files';
        if (key === 'R2_PUBLIC_IMAGES_URL') return 'https://images.example';
        return undefined;
      }),
    };
    const storageService = {
      ...storage,
      resolveBucket: jest.fn((kind: string) =>
        kind === 'PUBLIC_IMAGES' ? 'images' : 'files',
      ),
    } as unknown as StorageService;
    const referenceService = new R2ObjectReferenceService(
      prisma as any,
      config as unknown as ConfigService,
      storageService,
    );
    const service = new R2OrphanAuditService(
      config as unknown as ConfigService,
      storageService,
      cleanup as unknown as StorageCleanupService,
      referenceService,
    );
    return { service, cleanup, prisma, referenceService };
  }

  it('reports only old unreferenced objects and never deletes in dry-run', async () => {
    const { service, cleanup } = harness();
    const summary = await service.run({
      now: new Date('2026-08-24T00:00:00.000Z'),
      graceHours: 24,
    });
    expect(summary).toMatchObject({
      dryRun: true,
      scanned: 4,
      referenced: 2,
      candidateOrphans: 2,
      eligibleCandidates: 1,
      skippedByGracePeriod: 1,
      bytesRecoverable: 200,
      deleted: 0,
    });
    expect(cleanup.cleanupObject).not.toHaveBeenCalled();
  });

  it('requires delete mode and keeps repeated deletion idempotent', async () => {
    const { service, cleanup } = harness();
    const options = {
      deleteMode: true,
      now: new Date('2026-08-24T00:00:00.000Z'),
      graceHours: 24,
      batchSize: 10,
    };
    await expect(service.run(options)).resolves.toMatchObject({ deleted: 1 });
    await expect(service.run(options)).resolves.toMatchObject({ deleted: 1 });
    expect(cleanup.cleanupObject).toHaveBeenCalledTimes(2);
    expect(cleanup.cleanupObject).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: 'images', key: 'products/orphan.png' }),
    );
  });

  it('protects reported chat evidence and private dispute attachment references', async () => {
    const { referenceService, prisma } = harness();
    prisma.message.findMany.mockResolvedValue([
      {
        id: 'reported-message',
        conversationId: 'reported-conversation',
        imageUrl: null,
        imageBucket: 'images',
        imageKey: 'reported-chat.png',
        imageMeta: null,
        isRevoked: true,
      },
    ]);
    prisma.disputeComment.findMany.mockResolvedValue([
      {
        id: 'comment-1',
        attachments: [
          {
            id: 'attachment-1',
            storageKey: 'disputes/dispute-1/evidence.png',
            originalName: 'evidence.png',
            mimeType: 'image/png',
            size: 123,
          },
        ],
      },
    ]);

    const references = await referenceService.checkReferences([
      { logicalBucket: 'PUBLIC_IMAGES', key: 'reported-chat.png' },
      { logicalBucket: 'PUBLIC_IMAGES', key: 'recalled-chat.png' },
      {
        logicalBucket: 'PRIVATE_FILES',
        key: 'disputes/dispute-1/evidence.png',
      },
    ]);
    expect(references).toContain('PUBLIC_IMAGES\u0000reported-chat.png');
    expect(references).not.toContain('PUBLIC_IMAGES\u0000recalled-chat.png');
    expect(references).toContain(
      'PRIVATE_FILES\u0000disputes/dispute-1/evidence.png',
    );
  });
});
