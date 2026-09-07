import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { R2CleanupQueueService } from "../storage/r2-cleanup-queue.service";
import type {
  StorageObject,
  StorageUploadFile,
} from "../storage/storage.interface";
import { validateDisputeAttachmentFile } from "../disputes/attachments/dispute-attachment.validation";
import {
  DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS,
  DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES,
} from "../disputes/attachments/dispute-attachment.constants";
import { sanitizeDownloadFilename } from "../common/http/content-disposition.util";

export const PAYOUT_PROOF_MAX_BYTES = 10 * 1024 * 1024;

export function validatePayoutProof(file?: StorageUploadFile) {
  if (!file)
    throw new BadRequestException(
      "Vui lòng tải lên chứng từ chuyển khoản trước khi xác nhận đã thanh toán.",
    );
  if (file.originalname.length > 191)
    throw new BadRequestException("Tên chứng từ quá dài (tối đa 191 ký tự).");
  try {
    validateDisputeAttachmentFile(file, {
      maxFiles: 1,
      maxSizeBytes: PAYOUT_PROOF_MAX_BYTES,
    });
  } catch {
    throw new BadRequestException(
      "Chỉ hỗ trợ JPG, PNG, WEBP hoặc PDF, tối đa 10 MB.",
    );
  }
  const b = file.buffer;
  const valid =
    Buffer.isBuffer(b) &&
    b.length === file.size &&
    b.length > 0 &&
    ((file.mimetype === "application/pdf" &&
      b.subarray(0, 5).toString() === "%PDF-") ||
      (file.mimetype === "image/png" &&
        b
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
      (file.mimetype === "image/jpeg" &&
        b[0] === 255 &&
        b[1] === 216 &&
        b[2] === 255) ||
      (file.mimetype === "image/webp" &&
        b.subarray(0, 4).toString() === "RIFF" &&
        b.subarray(8, 12).toString() === "WEBP"));
  if (!valid)
    throw new BadRequestException(
      "Nội dung chứng từ không khớp định dạng tệp.",
    );
}

@Injectable()
export class PayoutEvidenceService {
  private readonly logger = new Logger(PayoutEvidenceService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly cleanup: R2CleanupQueueService,
  ) {}

  async upload(payoutId: string, file: StorageUploadFile) {
    validatePayoutProof(file);
    try {
      return await this.storage.uploadPrivateFile(
        {
          ...file,
          originalname: sanitizeDownloadFilename(file.originalname, "chung-tu"),
        },
        {
          keyPrefix: `payouts/${payoutId}/proofs`,
          allowedExts: [...DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS],
          allowedMimeTypes: [...DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES],
          maxSizeBytes: PAYOUT_PROOF_MAX_BYTES,
        },
      );
    } catch {
      throw new ServiceUnavailableException(
        "Không thể tải chứng từ lên. Vui lòng thử lại.",
      );
    }
  }

  async compensate(payoutId: string, stored: StorageObject) {
    // Always use reference-aware worker: even an ambiguous commit must never delete evidence.
    try {
      await this.cleanup.enqueue({
        bucket: stored.bucket,
        key: stored.key,
        entityType: "payout_payment_proof",
        entityId: payoutId,
        reason: "payout_payment_not_linked",
      });
    } catch {
      this.logger.error(
        `Payout ${payoutId}: không thể xếp lịch dọn chứng từ chưa liên kết; cần chạy orphan audit.`,
      );
    }
  }

  async stream(payoutId: string, proofId: string, ownerUserId?: string) {
    const proof = await this.prisma.payoutPaymentProof.findFirst({
      where: {
        id: proofId,
        payoutRequestId: payoutId,
        ...(ownerUserId
          ? { payoutRequest: { seller: { userId: ownerUserId } } }
          : {}),
      },
    });
    if (!proof)
      throw new NotFoundException("Không tìm thấy chứng từ chuyển khoản.");
    try {
      const stored = await this.storage.streamPrivateFile(proof.storageKey);
      return {
        stream: stored.stream,
        originalName: proof.originalName,
        mimeType: proof.mimeType,
        size: proof.size,
      };
    } catch {
      throw new ServiceUnavailableException(
        "Không thể tải chứng từ. Vui lòng thử lại.",
      );
    }
  }
}
