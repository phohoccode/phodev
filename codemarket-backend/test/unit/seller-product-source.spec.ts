import { ForbiddenException } from '@nestjs/common';
import { RoleName } from '@prisma/client';
import { Readable } from 'stream';
import { SellerService } from '../../src/seller/seller.service';
import { R2StorageDriver } from '../../src/storage/drivers/r2-storage.driver';

describe('seller product source management', () => {
  const sourceRecord = {
    id: 'file-1',
    productId: 'product-1',
    originalName: 'source.zip',
    fileName: 'stored.zip',
    fileExt: '.zip',
    mimeType: 'application/zip',
    size: 1024,
    path: 'products/product-1/stored.zip',
    storageDriver: 'r2',
    bucket: 'private-files',
    storageKey: 'products/product-1/stored.zip',
    version: null,
    checksum: null,
    isActive: true,
    createdAt: new Date('2026-09-02T07:30:00.000Z'),
    updatedAt: new Date('2026-09-02T07:30:00.000Z'),
    deletedAt: null,
  };

  function harness(files = [sourceRecord]) {
    const prisma = {
      product: {
        findFirst: jest.fn().mockResolvedValue({ files }),
      },
    };
    const storage = {
      streamPrivateFile: jest.fn().mockResolvedValue({
        stream: Readable.from(Buffer.from('source')),
        contentLength: 6,
        contentType: 'application/zip',
      }),
    };
    const service = new SellerService(
      prisma as never,
      { get: jest.fn() } as never,
      storage as never,
      {} as never,
    );
    return { prisma, storage, service };
  }

  it('returns public metadata and queries by seller ownership plus active state', async () => {
    const { prisma, service } = harness();

    const result = await service.getActiveSource(
      'seller-user-1',
      RoleName.seller,
      'product-1',
    );

    expect(result).toMatchObject({
      id: 'file-1',
      originalName: 'source.zip',
      fileExt: '.zip',
      size: 1024,
      isActive: true,
    });
    expect(result).not.toHaveProperty('storageKey');
    expect(result).not.toHaveProperty('bucket');
    expect(result).not.toHaveProperty('path');
    expect(prisma.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'product-1',
          deletedAt: null,
          seller: { userId: 'seller-user-1' },
        },
      }),
    );
  });

  it('derives the private object server-side and streams it for the owner', async () => {
    const { service, storage } = harness();

    const result = await service.prepareSourceDownload(
      'seller-user-1',
      RoleName.seller,
      'product-1',
    );

    expect(storage.streamPrivateFile).toHaveBeenCalledWith(
      'products/product-1/stored.zip',
    );
    expect(result).toMatchObject({
      fileName: 'source.zip',
      mimeType: 'application/zip',
      size: 6,
    });
  });

  it('denies source metadata and downloads when the product is not owned', async () => {
    const { prisma, service, storage } = harness();
    prisma.product.findFirst.mockResolvedValue(null);

    await expect(
      service.getActiveSource(
        'other-seller-user',
        RoleName.seller,
        'product-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.prepareSourceDownload(
        'other-seller-user',
        RoleName.seller,
        'product-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.streamPrivateFile).not.toHaveBeenCalled();
  });

  it('rejects unsupported and oversized archives before contacting R2', async () => {
    const driver = new R2StorageDriver({
      get: jest.fn((key: string) =>
        key === 'R2_FILES_BUCKET' ? 'private-files' : undefined,
      ),
    } as never);
    const options = {
      keyPrefix: 'products/product-1/files',
      allowedExts: ['.zip', '.rar'],
      allowedMimeTypes: ['application/zip', 'application/vnd.rar'],
      maxSizeBytes: 1024,
    };

    await expect(
      driver.uploadPrivateFile(
        {
          buffer: Buffer.from('invalid'),
          originalname: 'source.exe',
          mimetype: 'application/octet-stream',
          size: 7,
        },
        options,
      ),
    ).rejects.toThrow('Dinh dang file khong hop le');
    await expect(
      driver.uploadPrivateFile(
        {
          buffer: Buffer.alloc(1025),
          originalname: 'source.zip',
          mimetype: 'application/zip',
          size: 1025,
        },
        options,
      ),
    ).rejects.toThrow('Kích thước file vượt quá giới hạn');
  });
});
