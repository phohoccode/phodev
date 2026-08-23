import { BadRequestException, ConflictException } from '@nestjs/common';
import { DisputeReason, DisputeStatus, OrderStatus } from '@prisma/client';
import { DisputesService } from '../../src/disputes/disputes.service';
import { DisputeAttachmentCleanupService } from '../../src/disputes/attachments/dispute-attachment-cleanup.service';
import { DISPUTE_ATTACHMENT_MAX_FILES } from '../../src/disputes/attachments/dispute-attachment.constants';
import { PrismaService } from '../../src/prisma/prisma.service';
import type { StorageUploadFile } from '../../src/storage/storage.interface';
import { StorageService } from '../../src/storage/storage.service';

describe('Dispute attachment create flow', () => {
  const buyerId = 'buyer-1';
  const order = {
    id: 'order-1',
    userId: buyerId,
    status: OrderStatus.paid,
    deletedAt: null,
    items: [{ id: 'item-1', productId: 'product-1', sellerId: 'seller-1' }],
  };

  function file(
    originalname: string,
    mimetype: string,
    size = 1024,
  ): StorageUploadFile {
    return { buffer: Buffer.alloc(1), originalname, mimetype, size };
  }

  function input() {
    return {
      orderId: order.id,
      orderItemId: order.items[0].id,
      reason: DisputeReason.download_failed,
      description: 'The purchased source archive cannot be downloaded.',
    };
  }

  function harness(options: {
    existing?: boolean;
    missingOrder?: boolean;
    transactionError?: Error;
    upload?: (file: StorageUploadFile, disputeId: string) => unknown;
  } = {}) {
    const txDisputeCreate = jest.fn().mockResolvedValue({ id: 'dispute-1' });
    const tx = { dispute: { create: txDisputeCreate } };
    const persistedAttachments = () =>
      txDisputeCreate.mock.calls[0]?.[0]?.data?.comments?.create?.attachments ?? [];

    const prisma = {
      order: {
        findFirst: jest.fn().mockResolvedValue(options.missingOrder ? null : order),
      },
      dispute: {
        findUnique: jest.fn().mockResolvedValue(
          options.existing ? { id: 'existing-dispute' } : null,
        ),
        findUniqueOrThrow: jest.fn().mockImplementation(async () => ({
          id: 'dispute-1',
          comments: [{ attachments: persistedAttachments() }],
        })),
      },
      $transaction: jest.fn().mockImplementation(async (callback: (value: unknown) => unknown) => {
        if (options.transactionError) throw options.transactionError;
        return callback(tx);
      }),
    } as unknown as PrismaService;

    const storageMock = {
      uploadDisputeAttachment: jest.fn().mockImplementation(async (uploadedFile, disputeId) => {
        const ext = uploadedFile.originalname.slice(uploadedFile.originalname.lastIndexOf('.'));
        if (options.upload) return options.upload(uploadedFile, disputeId);
        return {
          driver: 'r2',
          bucket: 'private-files',
          key: `disputes/${disputeId}/stored${ext}`,
          originalName: uploadedFile.originalname,
          mimeType: uploadedFile.mimetype,
          size: uploadedFile.size,
          ext,
        };
      }),
    };
    const storageService = storageMock as unknown as StorageService;
    const cleanupMock = {
      cleanupUploadedAttachments: jest.fn().mockResolvedValue(undefined),
    };
    const cleanup = cleanupMock as unknown as DisputeAttachmentCleanupService;
    const wallet = { holdSaleTransactionForDispute: jest.fn().mockResolvedValue(true) };
    const notifications = { disputeOpened: jest.fn().mockResolvedValue({ status: 'QUEUED' }) };

    const service = new DisputesService(
      prisma,
      notifications as any,
      {} as any,
      wallet as any,
      storageService,
      cleanup,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    return {
      service,
      prisma,
      storageService: storageMock,
      cleanup: cleanupMock,
      wallet,
      notifications,
      txDisputeCreate,
    };
  }

  it('creates a dispute without attachments and preserves existing side effects', async () => {
    const h = harness();

    await h.service.create(buyerId, input());

    expect(h.storageService.uploadDisputeAttachment).not.toHaveBeenCalled();
    expect(h.wallet.holdSaleTransactionForDispute).toHaveBeenCalledWith(
      expect.anything(),
      'item-1',
    );
    expect(h.notifications.disputeOpened).toHaveBeenCalledWith(
      'dispute-1',
      expect.objectContaining({ required: true, prisma: expect.anything() }),
    );
  });

  it.each([
    ['image', file('evidence.jpg', 'image/jpeg')],
    ['PDF', file('evidence.pdf', 'application/pdf')],
  ])('persists backend-generated metadata for a valid %s', async (_label, uploadedFile) => {
    const h = harness();

    const result = await h.service.create(buyerId, input(), [uploadedFile]);
    const metadata = h.txDisputeCreate.mock.calls[0][0].data.comments.create.attachments[0];

    expect(metadata).toMatchObject({
      storageKey: expect.stringMatching(/^disputes\/.+\/stored\.(jpg|pdf)$/),
      originalName: uploadedFile.originalname,
      mimeType: uploadedFile.mimetype,
      size: uploadedFile.size,
    });
    expect(metadata.id).toEqual(expect.any(String));
    expect(result.comments[0].attachments[0]).not.toHaveProperty('storageKey');
  });

  it('rejects invalid executable attachments before upload', async () => {
    const h = harness();

    await expect(
      h.service.create(buyerId, input(), [file('malware.exe', 'application/octet-stream')]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.storageService.uploadDisputeAttachment).not.toHaveBeenCalled();
  });

  it('rejects oversize attachments before upload', async () => {
    const h = harness();

    await expect(
      h.service.create(buyerId, input(), [file('large.pdf', 'application/pdf', 10 * 1024 * 1024 + 1)]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.storageService.uploadDisputeAttachment).not.toHaveBeenCalled();
  });

  it('rejects too many attachments before upload', async () => {
    const h = harness();
    const files = Array.from({ length: DISPUTE_ATTACHMENT_MAX_FILES + 1 }, (_, index) =>
      file(`evidence-${index}.png`, 'image/png'),
    );

    await expect(h.service.create(buyerId, input(), files)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(h.storageService.uploadDisputeAttachment).not.toHaveBeenCalled();
  });

  it('cleans previously uploaded files after a partial upload failure', async () => {
    const h = harness({
      upload: jest
        .fn()
        .mockImplementationOnce(async (_file, disputeId) => ({
          driver: 'r2',
          bucket: 'private-files',
          key: `disputes/${disputeId}/one.png`,
          originalName: 'one.png',
          mimeType: 'image/png',
          size: 100,
          ext: '.png',
        }))
        .mockRejectedValueOnce(new Error('storage unavailable')),
    });

    await expect(
      h.service.create(buyerId, input(), [
        file('one.png', 'image/png'),
        file('two.png', 'image/png'),
      ]),
    ).rejects.toThrow('storage unavailable');
    expect(h.cleanup.cleanupUploadedAttachments).toHaveBeenCalledWith(
      [{ key: expect.stringMatching(/^disputes\/.+\/one\.png$/) }],
      'create_dispute',
    );
    expect(h.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('cleans all uploaded files when database persistence fails', async () => {
    const h = harness({ transactionError: new Error('database unavailable') });

    await expect(h.service.create(buyerId, input(), [file('one.png', 'image/png')])).rejects.toThrow(
      'database unavailable',
    );
    expect(h.cleanup.cleanupUploadedAttachments).toHaveBeenCalledWith(
      [{ key: expect.stringMatching(/^disputes\/.+\/stored\.png$/) }],
      'create_dispute',
    );
  });

  it('enforces the one-dispute rule before uploading files', async () => {
    const h = harness({ existing: true });

    await expect(h.service.create(buyerId, input(), [file('one.png', 'image/png')])).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(h.storageService.uploadDisputeAttachment).not.toHaveBeenCalled();
  });

  it('enforces order ownership and paid status before uploading files', async () => {
    const h = harness({ missingOrder: true });

    await expect(h.service.create(buyerId, input(), [file('one.png', 'image/png')])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(h.storageService.uploadDisputeAttachment).not.toHaveBeenCalled();
  });

  it('does not leak cleanup failures over the original database error', async () => {
    const h = harness({ transactionError: new Error('database unavailable') });
    h.cleanup.cleanupUploadedAttachments.mockRejectedValueOnce(new Error('delete unavailable'));

    await expect(h.service.create(buyerId, input(), [file('one.png', 'image/png')])).rejects.toThrow(
      'database unavailable',
    );
  });
});
