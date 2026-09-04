import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ProductStatus, RoleName } from '@prisma/client';
import { R2StorageDriver } from '../../src/storage/drivers/r2-storage.driver';
import { SellerService } from '../../src/seller/seller.service';

const uploadOptions = {
  keyPrefix: 'products/source-uploads/seller-1',
  allowedExts: ['.zip', '.rar'],
  allowedMimeTypes: ['application/zip', 'application/octet-stream'],
  maxSizeBytes: 50 * 1024 * 1024,
};

describe('direct product source uploads', () => {
  it('creates a short-lived, object-specific PUT session without returning an internal key', async () => {
    const driver = new R2StorageDriver(config());
    const session = await driver.createPrivateUploadSession({
      ...uploadOptions,
      fileName: 'source.zip',
      fileSize: 20 * 1024 * 1024,
      mimeType: 'application/zip',
      context: 'product:product-1',
    });

    expect(session.uploadId).toMatch(/\.zip$/);
    expect(session.uploadUrl).toContain('X-Amz-Expires=600');
    expect(session.headers).toMatchObject({
      'Content-Type': 'application/zip',
      'If-None-Match': '*',
    });
    expect(session).not.toHaveProperty('storageKey');
    expect(session).not.toHaveProperty('bucket');
  });

  it('rejects invalid extensions and oversized declarations before presigning', async () => {
    const driver = new R2StorageDriver(config());
    await expect(
      driver.createPrivateUploadSession({
        ...uploadOptions,
        fileName: 'source.exe',
        fileSize: 10,
        mimeType: 'application/octet-stream',
        context: 'new-product',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      driver.createPrivateUploadSession({
        ...uploadOptions,
        fileName: 'source.zip',
        fileSize: uploadOptions.maxSizeBytes + 1,
        mimeType: 'application/zip',
        context: 'new-product',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('HEAD-verifies ownership context, signed metadata, MIME and actual size', async () => {
    const driver = new R2StorageDriver(config());
    const uploadId = '123e4567-e89b-42d3-a456-426614174000.zip';
    const send = jest.fn().mockResolvedValue({
      ContentLength: 1024,
      ContentType: 'application/zip',
      Metadata: {
        uploadid: uploadId,
        originalname: Buffer.from('source.zip').toString('base64'),
        expectedsize: '1024',
        uploadcontext: Buffer.from('product:product-1').toString('base64'),
      },
    });
    (driver as any).client = { send };

    const stored = await driver.verifyPrivateUpload({
      ...uploadOptions,
      uploadId,
      context: 'product:product-1',
    });
    expect(stored).toMatchObject({
      originalName: 'source.zip',
      size: 1024,
      mimeType: 'application/zip',
    });

    send.mockResolvedValueOnce({
      ContentLength: 2048,
      ContentType: 'application/zip',
      Metadata: {
        uploadid: uploadId,
        originalname: Buffer.from('source.zip').toString('base64'),
        expectedsize: '1024',
        uploadcontext: Buffer.from('product:product-1').toString('base64'),
      },
    });
    await expect(
      driver.verifyPrivateUpload({
        ...uploadOptions,
        uploadId,
        context: 'product:product-1',
      }),
    ).rejects.toThrow('không khớp');
  });

  it('authorizes the owner, rechecks state, and makes finalize replay-safe', async () => {
    const source = {
      driver: 'r2' as const,
      bucket: 'private-files',
      key: 'products/source-uploads/seller-1/upload.zip',
      originalName: 'source.zip',
      mimeType: 'application/zip',
      size: 1024,
      ext: '.zip',
    };
    const created = {
      id: 'file-2',
      productId: 'product-1',
      originalName: source.originalName,
      fileName: 'upload.zip',
      fileExt: '.zip',
      mimeType: source.mimeType,
      size: source.size,
      path: source.key,
      storageDriver: 'r2',
      bucket: source.bucket,
      storageKey: source.key,
      version: '1.1.0',
      changelog: 'Fix',
      checksum: null,
      isActive: true,
      publishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };
    const tx = {
      $queryRaw: jest.fn(),
      product: {
        findFirst: jest.fn().mockResolvedValue({
          status: ProductStatus.approved,
          currentProductFileId: 'file-1',
          currentProductFile: { version: '1.0.0' },
        }),
        update: jest.fn(),
      },
      productFile: {
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn(),
        create: jest.fn().mockResolvedValue(created),
      },
    };
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'product-1',
          sellerId: 'seller-1',
          status: ProductStatus.approved,
          images: [],
          files: [],
          currentProductFile: { version: '1.0.0' },
        }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const storage = {
      verifyPrivateUpload: jest.fn().mockResolvedValue(source),
    };
    const cleanup = { safeDeleteObject: jest.fn() };
    const service = new SellerService(
      prisma as never,
      { get: jest.fn() } as never,
      storage as never,
      {} as never,
      cleanup as never,
    );
    const dto = {
      uploadId: '123e4567-e89b-42d3-a456-426614174000.zip',
      version: '1.1.0',
      changelog: 'Fix',
    };

    const result = await service.finalizeProductVersion(
      'user-1',
      RoleName.seller,
      'product-1',
      dto,
    );
    expect(result).not.toHaveProperty('storageKey');
    expect(tx.productFile.updateMany).toHaveBeenCalled();
    expect(tx.product.update).toHaveBeenCalled();

    tx.productFile.findFirst.mockResolvedValueOnce(created);
    tx.product.findFirst.mockResolvedValueOnce({
      status: ProductStatus.pending,
      currentProductFileId: created.id,
      currentProductFile: { version: created.version },
    });
    await expect(
      service.finalizeProductVersion(
        'user-1',
        RoleName.seller,
        'product-1',
        dto,
      ),
    ).resolves.toMatchObject({ id: created.id });
  });

  it('denies another seller before touching R2 and rejects state changes at finalize', async () => {
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }),
      },
      product: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const storage = { verifyPrivateUpload: jest.fn() };
    const service = new SellerService(
      prisma as never,
      { get: jest.fn() } as never,
      storage as never,
      {} as never,
    );
    await expect(
      service.finalizeProductVersion(
        'user-1',
        RoleName.seller,
        'other-product',
        {
          uploadId: '123e4567-e89b-42d3-a456-426614174000.zip',
          version: '1.1.0',
          changelog: 'Fix',
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.verifyPrivateUpload).not.toHaveBeenCalled();

    prisma.product.findFirst.mockResolvedValue({
      id: 'product-1',
      sellerId: 'seller-1',
      status: ProductStatus.admin_hidden,
      images: [],
      files: [],
      currentProductFile: { version: '1.0.0' },
    });
    await expect(
      service.createProductSourceUploadSession(
        'user-1',
        RoleName.seller,
        { fileName: 'source.zip', fileSize: 1024, mimeType: 'application/zip' },
        'product-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    const uploaded = {
      driver: 'r2' as const,
      bucket: 'private-files',
      key: 'products/source-uploads/seller-1/source.zip',
      originalName: 'source.zip',
      mimeType: 'application/zip',
      size: 1024,
      ext: '.zip',
    };
    storage.verifyPrivateUpload.mockResolvedValue(uploaded);
    const tx = {
      $queryRaw: jest.fn(),
      product: {
        findFirst: jest.fn().mockResolvedValue({
          status: ProductStatus.admin_hidden,
          currentProductFileId: 'file-1',
          currentProductFile: { version: '1.0.0' },
        }),
      },
      productFile: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const cleanup = { safeDeleteObject: jest.fn().mockResolvedValue(true) };
    const recheckingService = new SellerService(
      { ...prisma, $transaction: jest.fn((callback) => callback(tx)) } as never,
      { get: jest.fn() } as never,
      storage as never,
      {} as never,
      cleanup as never,
    );
    await expect(
      recheckingService.finalizeProductVersion(
        'user-1',
        RoleName.seller,
        'product-1',
        {
          uploadId: '123e4567-e89b-42d3-a456-426614174000.zip',
          version: '1.1.0',
          changelog: 'Fix',
        },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(cleanup.safeDeleteObject).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'finalize_failed' }),
    );
  });
});

function config() {
  return {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        R2_ENDPOINT: 'https://example.invalid',
        R2_ACCESS_KEY_ID: 'test-key',
        R2_SECRET_ACCESS_KEY: 'test-secret',
        R2_FILES_BUCKET: 'private-files',
        R2_UPLOAD_URL_EXPIRES_IN: '600',
      };
      return values[key];
    }),
  } as never;
}
