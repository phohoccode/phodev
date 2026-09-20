import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { DisputeStatus, RoleName } from '@prisma/client';
import { DisputesController } from '../../src/disputes/disputes.controller';
import { JwtAuthGuard } from '../../src/common/guards/jwt-auth.guard';
import { MAINTENANCE_SCOPES_KEY } from '../../src/maintenance/maintenance-scope.decorator';
import { MaintenanceScope } from '@prisma/client';
import { DisputesService } from '../../src/disputes/disputes.service';
import { DisputeAttachmentCleanupService } from '../../src/disputes/attachments/dispute-attachment-cleanup.service';
import { DISPUTE_ATTACHMENT_MAX_FILES } from '../../src/disputes/attachments/dispute-attachment.constants';
import { buildDisputeAttachmentContentDisposition } from '../../src/disputes/attachments/dispute-attachment.filename';
import { PrismaService } from '../../src/prisma/prisma.service';
import type { StorageUploadFile } from '../../src/storage/storage.interface';
import { StorageService } from '../../src/storage/storage.service';

describe('Dispute comment attachments and private access', () => {
  const disputeId = 'dispute-1';
  const buyerId = 'buyer-1';
  const sellerUserId = 'seller-user-1';
  const sellerId = 'seller-1';
  const adminId = 'admin-1';
  const unrelatedUserId = 'unrelated-user-1';

  function file(
    originalname: string,
    mimetype: string,
    size = 1024,
  ): StorageUploadFile {
    return { buffer: Buffer.alloc(1), originalname, mimetype, size };
  }

  function metadata(id = 'attachment-1', extension = 'png') {
    return {
      id,
      storageKey: `disputes/${disputeId}/stored.${extension}`,
      originalName: `evidence.${extension}`,
      mimeType: extension === 'pdf' ? 'application/pdf' : 'image/png',
      size: 1024,
    };
  }

  function harness(options: {
    status?: DisputeStatus;
    comments?: Array<{ attachments?: unknown }>;
    upload?: (file: StorageUploadFile) => unknown;
  } = {}) {
    const dispute = {
      id: disputeId,
      buyerId,
      sellerId,
      status: options.status ?? DisputeStatus.open,
      comments: options.comments ?? [],
    };
    const commentCreate = jest.fn().mockImplementation(async ({ data }) => ({
      id: 'comment-1',
      ...data,
    }));
    const prisma = {
      dispute: {
        findUnique: jest.fn().mockResolvedValue(dispute),
      },
      disputeComment: {
        create: commentCreate,
        findMany: jest.fn().mockResolvedValue(options.comments ?? []),
      },
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: sellerId }),
      },
      $transaction: jest.fn(),
    } as unknown as PrismaService;

    const storageMock = {
      uploadDisputeAttachment: jest.fn().mockImplementation(async (uploadedFile) => {
        if (options.upload) return options.upload(uploadedFile);
        return {
          driver: 'r2',
          bucket: 'private-files',
          key: `disputes/${disputeId}/uploaded.png`,
          originalName: uploadedFile.originalname,
          mimeType: uploadedFile.mimetype,
          size: uploadedFile.size,
          ext: '.png',
        };
      }),
      streamDisputeAttachment: jest.fn().mockResolvedValue({
        stream: { pipe: jest.fn() },
        contentLength: 1024,
        contentType: 'image/png',
      }),
    };
    const cleanupMock = {
      cleanupUploadedAttachments: jest.fn().mockResolvedValue(undefined),
    };
    const sellerApproval = { assertApproved: jest.fn().mockResolvedValue(undefined) };
    const service = new DisputesService(
      prisma,
      {} as any,
      sellerApproval as any,
      {} as any,
      storageMock as unknown as StorageService,
      cleanupMock as unknown as DisputeAttachmentCleanupService,
      { get: jest.fn().mockReturnValue(undefined) } as any,
    );

    return {
      service,
      prisma,
      storageMock,
      cleanupMock,
      sellerApproval,
      commentCreate,
    };
  }

  it('keeps comment creation without attachments compatible', async () => {
    const h = harness();

    const result = await h.service.addComment(
      buyerId,
      RoleName.user,
      disputeId,
      { message: 'Additional evidence is available.' },
    );

    expect(result.attachments).toBeUndefined();
    expect(h.storageMock.uploadDisputeAttachment).not.toHaveBeenCalled();
    expect(h.commentCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        disputeId,
        authorId: buyerId,
        message: 'Additional evidence is available.',
      }),
    });
  });

  it('persists valid comment attachment metadata without exposing the storage key', async () => {
    const h = harness();

    const result = await h.service.addComment(
      buyerId,
      RoleName.user,
      disputeId,
      { message: 'Please review this screenshot.' },
      [file('screenshot.png', 'image/png')],
    );

    const persisted = h.commentCreate.mock.calls[0][0].data.attachments[0];
    expect(persisted).toMatchObject({
      storageKey: `disputes/${disputeId}/uploaded.png`,
      originalName: 'screenshot.png',
      mimeType: 'image/png',
      size: 1024,
    });
    expect(result.attachments).toBeTruthy();
    expect(result.attachments?.[0]).not.toHaveProperty('storageKey');
    expect(result.attachments?.[0]).toMatchObject({
      originalName: 'screenshot.png',
      mimeType: 'image/png',
      size: 1024,
    });
  });

  it.each([
    [file('malware.exe', 'application/octet-stream'), 'invalid file'],
    [file('large.pdf', 'application/pdf', 10 * 1024 * 1024 + 1), 'oversize file'],
  ])('rejects a comment %s before upload', async (uploadedFile) => {
    const h = harness();

    await expect(
      h.service.addComment(buyerId, RoleName.user, disputeId, { message: 'Evidence.' }, [
        uploadedFile,
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.storageMock.uploadDisputeAttachment).not.toHaveBeenCalled();
  });

  it('rejects too many comment attachments before upload', async () => {
    const h = harness();
    const files = Array.from({ length: DISPUTE_ATTACHMENT_MAX_FILES + 1 }, (_, index) =>
      file(`evidence-${index}.png`, 'image/png'),
    );

    await expect(
      h.service.addComment(buyerId, RoleName.user, disputeId, { message: 'Evidence.' }, files),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.storageMock.uploadDisputeAttachment).not.toHaveBeenCalled();
  });

  it('cleans partial comment uploads', async () => {
    const h = harness({
      upload: jest
        .fn()
        .mockImplementationOnce(async () => ({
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
      h.service.addComment(buyerId, RoleName.user, disputeId, { message: 'Evidence.' }, [
        file('one.png', 'image/png'),
        file('two.png', 'image/png'),
      ]),
    ).rejects.toThrow('storage unavailable');
    expect(h.cleanupMock.cleanupUploadedAttachments).toHaveBeenCalledWith(
      [{ key: `disputes/${disputeId}/one.png` }],
      'add_dispute_comment',
    );
    expect(h.commentCreate).not.toHaveBeenCalled();
  });

  it('cleans comment uploads when DB persistence fails', async () => {
    const h = harness();
    h.commentCreate.mockRejectedValueOnce(new Error('database unavailable'));

    await expect(
      h.service.addComment(buyerId, RoleName.user, disputeId, { message: 'Evidence.' }, [
        file('one.png', 'image/png'),
      ]),
    ).rejects.toThrow('database unavailable');
    expect(h.cleanupMock.cleanupUploadedAttachments).toHaveBeenCalledWith(
      [{ key: `disputes/${disputeId}/uploaded.png` }],
      'add_dispute_comment',
    );
  });

  it.each([DisputeStatus.resolved, DisputeStatus.rejected])(
    'does not allow attachments on a %s dispute',
    async (status) => {
      const h = harness({ status });

      await expect(
        h.service.addComment(buyerId, RoleName.user, disputeId, { message: 'Evidence.' }, [
          file('one.png', 'image/png'),
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(h.storageMock.uploadDisputeAttachment).not.toHaveBeenCalled();
      expect(h.commentCreate).not.toHaveBeenCalled();
    },
  );

  it('allows the buyer to stream a private attachment', async () => {
    const h = harness({ comments: [{ attachments: [metadata()] }] });

    await h.service.streamAttachment(buyerId, RoleName.user, disputeId, 'attachment-1');

    expect(h.storageMock.streamDisputeAttachment).toHaveBeenCalledWith(
      `disputes/${disputeId}/stored.png`,
    );
  });

  it('sanitizes attachment download filenames', () => {
    const header = buildDisputeAttachmentContentDisposition(
      '../evil\r\nname.pdf',
      'attachment',
    );

    expect(header).toContain('attachment;');
    expect(header).not.toContain('\r');
    expect(header).not.toContain('\n');
    expect(header).not.toContain('../');
  });

  it('allows the seller participant to stream a private attachment', async () => {
    const h = harness({ comments: [{ attachments: [metadata()] }] });

    await h.service.streamAttachment(sellerUserId, RoleName.seller, disputeId, 'attachment-1');

    expect(h.sellerApproval.assertApproved).toHaveBeenCalledWith(
      sellerUserId,
      RoleName.seller,
    );
  });

  it('allows Admin to stream a private attachment', async () => {
    const h = harness({ comments: [{ attachments: [metadata()] }] });

    await h.service.streamAttachment(adminId, RoleName.admin, disputeId, 'attachment-1');

    expect(h.storageMock.streamDisputeAttachment).toHaveBeenCalledTimes(1);
  });

  it('denies an unrelated authenticated user before storage access', async () => {
    const h = harness({ comments: [{ attachments: [metadata()] }] });

    await expect(
      h.service.streamAttachment(unrelatedUserId, RoleName.user, disputeId, 'attachment-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(h.storageMock.streamDisputeAttachment).not.toHaveBeenCalled();
  });

  it('returns controlled not found for invalid, cross-dispute, or raw-key identifiers', async () => {
    const h = harness({
      comments: [
        {
          attachments: [
            metadata(),
            {
              ...metadata('other-attachment'),
              storageKey: 'disputes/other-dispute/stored.png',
            },
          ],
        },
      ],
    });

    for (const attachmentId of ['missing', 'other-attachment', metadata().storageKey]) {
      await expect(
        h.service.streamAttachment(buyerId, RoleName.user, disputeId, attachmentId),
      ).rejects.toBeInstanceOf(NotFoundException);
    }
    expect(h.storageMock.streamDisputeAttachment).not.toHaveBeenCalled();
  });

  it('denies a missing authenticated identity through the service authorization fallback', async () => {
    const h = harness({ comments: [{ attachments: [metadata()] }] });

    await expect(
      h.service.streamAttachment(undefined as any, undefined as any, disputeId, 'attachment-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('keeps comment writes scoped and attachment reads authenticated', () => {
    const createScopes = Reflect.getMetadata(
      MAINTENANCE_SCOPES_KEY,
      DisputesController.prototype.create,
    );
    const commentScopes = Reflect.getMetadata(
      MAINTENANCE_SCOPES_KEY,
      DisputesController.prototype.comment,
    );

    expect(createScopes).toEqual(
      expect.arrayContaining([
        MaintenanceScope.REVIEWS_REPORTS,
        MaintenanceScope.UPLOADS,
      ]),
    );
    expect(commentScopes).toEqual(
      expect.arrayContaining([
        MaintenanceScope.REVIEWS_REPORTS,
        MaintenanceScope.UPLOADS,
      ]),
    );
    expect(
      Reflect.getMetadata(
        MAINTENANCE_SCOPES_KEY,
        DisputesController.prototype.attachment,
      ),
    ).toBeUndefined();
    expect(Reflect.getMetadata(GUARDS_METADATA, DisputesController)).toContain(
      JwtAuthGuard,
    );
  });
});
